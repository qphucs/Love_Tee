package com.lovetee.inventory.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.inventory.entity.StockMovement;
import com.lovetee.inventory.entity.StockMovementType;
import com.lovetee.inventory.repository.StockMovementRepository;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.product.repository.ProductVariantRepository;
import com.lovetee.store.StoreInventory;
import com.lovetee.store.StoreInventoryRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.*;

/**
 * The only place where store_inventories.stock_quantity changes. Every change locks the stock row
 * (store_inventories, PESSIMISTIC_WRITE), never lets the stock go below 0 and writes one stock_movements row in the same
 * transaction, so stock_quantity = SUM(change_qty) always holds (database/checks/stock_invariant.sql).
 * Used by the POS, online invoices (confirm / cancel), stock documents and the discontinuation of products.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class InventoryService {

    private final StoreInventoryRepository inventoryRepository;
    private final StockMovementRepository movementRepository;
    private final ProductVariantRepository variantRepository;
    private final Clock clock;

    /** Stock taken away by a discontinuation: number of SKUs that had stock and total units. */
    public record WriteOff(int skuCount, int units) {
    }

    // ---------------------------------------------------------------- the ledger

    /**
     * Adds delta (negative = out) to the stock of a variant in a store and records it. 409 with the SKU when the
     * store does not have enough. A missing stock row is created (only for an increase).
     */
    public int change(Integer storeId, Integer variantId, int delta, StockMovementType type, String reason,
                      Integer invoiceId, Integer actorAccountId) {
        return change(storeId, variantId, delta, type, reason, invoiceId, null, actorAccountId);
    }

    /** Same as above for a line of a stock document. */
    public int change(Integer storeId, Integer variantId, int delta, StockMovementType type, String reason,
                      Integer invoiceId, Integer documentId, Integer actorAccountId) {
        if (delta == 0) {
            throw new BadRequestException("Số lượng thay đổi phải khác 0");
        }
        StoreInventory inventory = inventoryRepository.findForUpdate(storeId, variantId).orElse(null);
        int current = quantityOf(inventory);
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
                .documentId(documentId)
                .createdByAccountId(actorAccountId)
                .createdAt(now())
                .build());
        return after;
    }

    /**
     * Sets the counted quantity (stocktake). Same quantity: nothing is written (rejectUnchanged = true refuses it,
     * for a one-line stocktake where a reason was typed for a difference). Returns the stock before.
     */
    public int setQuantity(Integer storeId, Integer variantId, int quantity, StockMovementType type, String reason,
                           Integer actorAccountId, Integer documentId, boolean rejectUnchanged) {
        if (quantity < 0) {
            throw new BadRequestException("Số lượng tồn kho không được âm");
        }
        int current = quantityOf(inventoryRepository.findForUpdate(storeId, variantId).orElse(null));
        if (quantity == current) {
            if (rejectUnchanged) {
                throw new BadRequestException("Số lượng thực tế bằng tồn hiện tại (" + current + "), không cần điều chỉnh");
            }
        } else {
            change(storeId, variantId, quantity - current, type, reason, null, documentId, actorAccountId);
        }
        return current;
    }

    /** Shelf of a stock row (not a stock change: no movement). */
    public void updateShelf(Integer storeId, Integer variantId, String shelfLocation) {
        StoreInventory row = inventoryRepository.findForUpdate(storeId, variantId)
                .orElseGet(() -> StoreInventory.builder().storeId(storeId).variantId(variantId).stockQuantity(0).build());
        row.setShelfLocation(shelfLocation == null || shelfLocation.isBlank() ? null : shelfLocation.trim());
        inventoryRepository.save(row);
    }

    /** Stock of one variant in one store (0 when the store never had it). */
    @Transactional(readOnly = true)
    public int stockOf(Integer storeId, Integer variantId) {
        return inventoryRepository.findByStoreIdAndVariantId(storeId, variantId)
                .map(StoreInventory::getStockQuantity).orElse(0);
    }

    /** Units and SKUs with stock among these variants, in every store (preview of a discontinuation). */
    @Transactional(readOnly = true)
    public WriteOff stockOfVariants(Collection<Integer> variantIds) {
        if (variantIds.isEmpty()) {
            return new WriteOff(0, 0);
        }
        Map<Integer, Integer> units = new HashMap<>();
        for (StoreInventory row : inventoryRepository.findByVariantIdIn(variantIds)) {
            if (quantityOf(row) > 0) {
                units.merge(row.getVariantId(), row.getStockQuantity(), Integer::sum);
            }
        }
        return new WriteOff(units.size(), units.values().stream().mapToInt(Integer::intValue).sum());
    }

    /**
     * Discontinuation: the whole stock of these variants goes to 0 in every store and warehouse, one 'discontinue'
     * movement (change = -stock) per stock row, rows locked in a fixed order (store, variant).
     */
    public WriteOff writeOffVariants(Collection<Integer> variantIds, String reason, Integer actorAccountId) {
        if (variantIds.isEmpty()) {
            return new WriteOff(0, 0);
        }
        List<List<Integer>> keys = inventoryRepository.findByVariantIdIn(variantIds).stream()
                .map(row -> List.of(row.getStoreId(), row.getVariantId()))
                .sorted(Comparator.<List<Integer>>comparingInt(key -> key.get(0)).thenComparingInt(key -> key.get(1)))
                .toList();
        Set<Integer> skus = new HashSet<>();
        int units = 0;
        for (List<Integer> key : keys) {
            int removed = writeOff(key.get(0), key.get(1), reason, actorAccountId);
            if (removed > 0) {
                skus.add(key.get(1));
                units += removed;
            }
        }
        return new WriteOff(skus.size(), units);
    }

    /** Sets one stock row to 0 with a 'discontinue' movement; returns the units removed. */
    private int writeOff(Integer storeId, Integer variantId, String reason, Integer actorAccountId) {
        int current = quantityOf(inventoryRepository.findForUpdate(storeId, variantId).orElse(null));
        if (current > 0) {
            change(storeId, variantId, -current, StockMovementType.DISCONTINUE, reason, null, null, actorAccountId);
        }
        return current;
    }

    /**
     * Puts back the stock an invoice took (cancelled invoice): every sale movement of the invoice is reversed in its own
     * store with type cancel_restore. Goods of a SKU discontinued meanwhile are written off right after (the stock of a
     * discontinued SKU stays 0). Returns false when the invoice has no sale movement (taken before the ledger).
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
                if (!isSellable(key.get(1))) {
                    change(key.get(0), key.get(1), -quantity, StockMovementType.DISCONTINUE,
                            "Hàng hoàn từ hóa đơn " + invoiceCode + " thuộc sản phẩm đã ngừng kinh doanh", invoiceId,
                            actorAccountId);
                }
            }
        });
        return hasSale;
    }

    // ---------------------------------------------------------------- helpers

    private boolean isSellable(Integer variantId) {
        return variantRepository.findById(variantId.longValue())
                .map(variant -> Boolean.TRUE.equals(variant.getIsActive()) && variant.getProduct() != null
                        && Boolean.TRUE.equals(variant.getProduct().getIsActive()))
                .orElse(false);
    }

    private String describe(Integer variantId) {
        return variantRepository.findById(variantId.longValue())
                .map(InventoryService::describe)
                .orElse("sản phẩm #" + variantId);
    }

    static String describe(ProductVariant variant) {
        return variant.getSku() + " (" + variant.getProduct().getProductName() + " " + variant.getSize()
                + "/" + variant.getColor() + ")";
    }

    private static int quantityOf(StoreInventory row) {
        return row == null || row.getStockQuantity() == null ? 0 : row.getStockQuantity();
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
    }

    private static String truncate(String value) {
        return value == null || value.length() <= 255 ? value : value.substring(0, 255);
    }
}
