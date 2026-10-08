package com.lovetee.inventory.service;

import com.lovetee.account.service.AccountDirectory;
import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.repository.InvoiceRepository;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.PageResponse;
import com.lovetee.inventory.dto.StockDtos.*;
import com.lovetee.inventory.entity.StockMovement;
import com.lovetee.inventory.entity.StockMovementType;
import com.lovetee.inventory.repository.StockMovementRepository;
import com.lovetee.inventory.repository.StoreStockQuery;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.product.repository.ProductVariantRepository;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.staff.StoreAccessService;
import com.lovetee.store.Store;
import com.lovetee.store.StoreInventory;
import com.lovetee.store.StoreInventoryRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.stream.Collectors;

/**
 * The only place where store_inventories.stock_quantity changes. Every change locks the stock row
 * (store_inventories, PESSIMISTIC_WRITE), never lets the stock go below 0 and writes one stock_movements row in the same
 * transaction. Used by the POS, online invoices (confirm / cancel), the store stock screen and the admin product form.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class InventoryService {

    private static final int MAX_PAGE_SIZE = 100;

    private final StoreInventoryRepository inventoryRepository;
    private final StockMovementRepository movementRepository;
    private final ProductVariantRepository variantRepository;
    private final StoreStockQuery stockQuery;
    private final StoreAccessService storeAccessService;
    private final InvoiceRepository invoiceRepository;
    private final AccountDirectory accountDirectory;
    private final Clock clock;

    // ---------------------------------------------------------------- the ledger

    /**
     * Adds delta (negative = out) to the stock of a variant in a store and records it. 409 with the SKU when the
     * store does not have enough. A missing stock row is created (only for an increase).
     */
    public int change(Integer storeId, Integer variantId, int delta, StockMovementType type, String reason,
                      Integer invoiceId, Integer actorAccountId) {
        if (delta == 0) {
            throw new BadRequestException("Số lượng thay đổi phải khác 0");
        }
        StoreInventory inventory = inventoryRepository.findForUpdate(storeId, variantId).orElse(null);
        int current = inventory == null || inventory.getStockQuantity() == null ? 0 : inventory.getStockQuantity();
        int after = current + delta;
        if (after < 0) {
            throw new ConflictException(String.format("Không đủ hàng: %s còn %d, cần %d", describe(variantId), current, -delta));
        }
        if (inventory == null) {
            inventory = StoreInventory.builder().storeId(storeId).variantId(variantId).build();
        }
        inventory.setStockQuantity(after);
        inventoryRepository.save(inventory);
        movementRepository.save(StockMovement.builder()
                .storeId(storeId)
                .variantId(variantId)
                .changeQty(delta)
                .qtyAfter(after)
                .type(type.getCode())
                .reason(truncate(reason))
                .invoiceId(invoiceId)
                .createdByAccountId(actorAccountId)
                .createdAt(now())
                .build());
        return after;
    }

    /**
     * Sets the counted quantity (type adjust, or import for a first stock). Same quantity: only the shelf changes
     * (rejectUnchanged = true refuses it instead, for the stock screen where a reason was typed for a difference).
     */
    public int setQuantity(Integer storeId, Integer variantId, int quantity, StockMovementType type, String reason,
                           Integer actorAccountId, String shelfLocation, boolean rejectUnchanged) {
        if (quantity < 0) {
            throw new BadRequestException("Số lượng tồn kho không được âm");
        }
        StoreInventory inventory = inventoryRepository.findForUpdate(storeId, variantId).orElse(null);
        int current = inventory == null || inventory.getStockQuantity() == null ? 0 : inventory.getStockQuantity();
        if (quantity == current) {
            if (rejectUnchanged) {
                throw new BadRequestException("Số lượng thực tế bằng tồn hiện tại (" + current + "), không cần điều chỉnh");
            }
        } else {
            change(storeId, variantId, quantity - current, type, reason, null, actorAccountId);
        }
        if (shelfLocation != null) {
            updateShelf(storeId, variantId, shelfLocation);
        }
        return quantity;
    }

    /** Shelf of a stock row (not a stock change: no movement). */
    private void updateShelf(Integer storeId, Integer variantId, String shelfLocation) {
        StoreInventory row = inventoryRepository.findForUpdate(storeId, variantId)
                .orElseGet(() -> StoreInventory.builder().storeId(storeId).variantId(variantId).stockQuantity(0).build());
        row.setShelfLocation(shelfLocation.isBlank() ? null : shelfLocation.trim());
        inventoryRepository.save(row);
    }

    /** Stock of one variant in one store (0 when the store never had it). */
    @Transactional(readOnly = true)
    public int stockOf(Integer storeId, Integer variantId) {
        return inventoryRepository.findByStoreIdAndVariantId(storeId, variantId)
                .map(StoreInventory::getStockQuantity).orElse(0);
    }

    /**
     * Puts back the stock an invoice took (cancelled invoice): every sale movement of the invoice is reversed in its own
     * store with type cancel_restore. Returns false when the invoice has no sale movement (taken before the ledger).
     */
    public boolean restoreInvoice(Integer invoiceId, String invoiceCode, Integer actorAccountId) {
        List<StockMovement> movements = movementRepository.findByInvoiceIdOrderByMovementIdAsc(invoiceId);
        // net quantity still out per store + variant (a restore already done is subtracted)
        Map<List<Integer>, Integer> outstanding = new TreeMap<>(Comparator.<List<Integer>>comparingInt(key -> key.get(0))
                .thenComparingInt(key -> key.get(1)));
        boolean hasSale = false;
        for (StockMovement movement : movements) {
            StockMovementType type = StockMovementType.fromCode(movement.getType()).orElse(null);
            if (type == null || (!type.isSale() && type != StockMovementType.CANCEL_RESTORE)) {
                continue;
            }
            hasSale |= type.isSale();
            outstanding.merge(List.of(movement.getStoreId(), movement.getVariantId()), -movement.getChangeQty(), Integer::sum);
        }
        // sorted by store and variant: rows are always locked in the same order (no deadlock)
        outstanding.forEach((key, quantity) -> {
            if (quantity > 0) {
                change(key.get(0), key.get(1), quantity, StockMovementType.CANCEL_RESTORE,
                        "Hoàn kho do hủy hóa đơn " + invoiceCode, invoiceId, actorAccountId);
            }
        });
        return hasSale;
    }

    // ---------------------------------------------------------------- store stock screen

    @Transactional(readOnly = true)
    public StockList list(AuthenticatedUser user, Integer storeId, String keyword, String filter, int page, int size) {
        Store store = storeAccessService.storeFor(user, storeId);
        StoreStockQuery.Filter stockFilter = parseFilter(filter);
        int pageSize = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
        int pageIndex = Math.max(page, 0);
        long total = stockQuery.count(store.getStoreId(), keyword, stockFilter, false);
        List<StockRow> rows = stockQuery.search(store.getStoreId(), keyword, stockFilter, false, pageIndex * pageSize, pageSize);
        PageResponse<StockRow> result = PageResponse.<StockRow>builder()
                .items(rows)
                .page(pageIndex)
                .size(pageSize)
                .totalItems(total)
                .totalPages((int) Math.ceil(total / (double) pageSize))
                .build();
        return new StockList(store.getStoreId(), store.getStoreCode(), store.getStoreName(), result,
                stockQuery.counts(store.getStoreId()));
    }

    public StockRow importStock(AuthenticatedUser user, ImportRequest request) {
        Store store = storeAccessService.storeFor(user, request.getStoreId());
        ProductVariant variant = findVariant(request.getVariantId());
        String reason = request.getReason() == null || request.getReason().isBlank() ? "Nhập hàng" : request.getReason().trim();
        change(store.getStoreId(), request.getVariantId(), request.getQuantity(), StockMovementType.IMPORT, reason, null,
                user.accountId());
        if (request.getShelfLocation() != null) {
            updateShelf(store.getStoreId(), request.getVariantId(), request.getShelfLocation());
        }
        log.info("Account {} imported {} x {} into store {}", user.accountId(), request.getQuantity(), variant.getSku(),
                store.getStoreCode());
        return row(store.getStoreId(), request.getVariantId());
    }

    public StockRow adjust(AuthenticatedUser user, AdjustRequest request) {
        Store store = storeAccessService.storeFor(user, request.getStoreId());
        findVariant(request.getVariantId());
        setQuantity(store.getStoreId(), request.getVariantId(), request.getActualQuantity(), StockMovementType.ADJUST,
                request.getReason().trim(), user.accountId(), null, true);
        return row(store.getStoreId(), request.getVariantId());
    }

    @Transactional(readOnly = true)
    public PageResponse<Movement> movements(AuthenticatedUser user, Integer storeId, Integer variantId, int page, int size) {
        Store store = storeAccessService.storeFor(user, storeId);
        findVariant(variantId);
        Page<StockMovement> result = movementRepository.findByStoreIdAndVariantIdOrderByCreatedAtDescMovementIdDesc(
                store.getStoreId(), variantId, PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE)));
        Map<Integer, String> invoiceCodes = invoiceRepository.findAllById(result.getContent().stream()
                        .map(StockMovement::getInvoiceId).filter(Objects::nonNull).map(Integer::longValue).collect(Collectors.toSet()))
                .stream().collect(Collectors.toMap(invoice -> invoice.getInvoiceId().intValue(), Invoice::getInvoiceCode));
        Map<Integer, String> names = accountDirectory.displayNames(result.getContent().stream().map(StockMovement::getCreatedByAccountId)
                .collect(Collectors.toSet()));
        return PageResponse.from(result, movement -> new Movement(movement.getMovementId(), movement.getType(),
                StockMovementType.fromCode(movement.getType()).map(StockMovementType::getLabel).orElse(movement.getType()),
                movement.getChangeQty(), movement.getQtyAfter(), movement.getReason(), movement.getInvoiceId(),
                movement.getInvoiceId() == null ? null : invoiceCodes.get(movement.getInvoiceId()),
                names.get(movement.getCreatedByAccountId()), movement.getCreatedAt()));
    }

    private StockRow row(Integer storeId, Integer variantId) {
        // the stock is read with plain SQL: write the pending JPA changes first
        inventoryRepository.flush();
        return stockQuery.findOne(storeId, variantId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy sản phẩm #" + variantId));
    }

    private ProductVariant findVariant(Integer variantId) {
        return variantRepository.findById(variantId.longValue())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy sản phẩm #" + variantId));
    }

    private String describe(Integer variantId) {
        return variantRepository.findById(variantId.longValue())
                .map(variant -> variant.getSku() + " (" + variant.getProduct().getProductName() + " " + variant.getSize()
                        + "/" + variant.getColor() + ")")
                .orElse("sản phẩm #" + variantId);
    }

    private static StoreStockQuery.Filter parseFilter(String filter) {
        if (filter == null || filter.isBlank() || "all".equalsIgnoreCase(filter)) {
            return StoreStockQuery.Filter.ALL;
        }
        return switch (filter.trim().toLowerCase(Locale.ROOT)) {
            case "low" -> StoreStockQuery.Filter.LOW;
            case "out" -> StoreStockQuery.Filter.OUT;
            default -> throw new BadRequestException("Bộ lọc tồn kho không hợp lệ: " + filter);
        };
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
    }

    private static String truncate(String value) {
        return value == null || value.length() <= 255 ? value : value.substring(0, 255);
    }
}
