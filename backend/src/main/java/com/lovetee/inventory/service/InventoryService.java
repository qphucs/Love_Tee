package com.lovetee.inventory.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.inventory.entity.Inventory;
import com.lovetee.inventory.entity.StockMovement;
import com.lovetee.inventory.entity.StockMovementType;
import com.lovetee.inventory.repository.InventoryRepository;
import com.lovetee.inventory.repository.StockMovementRepository;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.product.repository.ProductVariantRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.*;

/**
 * The only place where inventories.stock_quantity changes (one shop, one stock for the online shop and the counter).
 * Every change locks the stock row (PESSIMISTIC_WRITE), never lets the stock go below 0 and writes one
 * stock_movements row in the same transaction, so stock_quantity = SUM(change_qty) always holds
 * (database/checks/stock_invariant.sql). Several rows are always locked in variant_id order (no deadlock).
 * Used by the POS, online invoices (confirm / cancel), stock documents and the discontinuation of products.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class InventoryService {

    private final InventoryRepository inventoryRepository;
    private final StockMovementRepository movementRepository;
    private final ProductVariantRepository variantRepository;
    private final Clock clock;

    /** Stock taken away by a discontinuation: number of SKUs that had stock and total units. */
    public record WriteOff(int skuCount, int units) {
    }

    /**
     * Stock of a variant: on hand, held by online orders waiting for confirmation, and what can still be sold online
     * (never below 0: the counter may sell goods held by a pending order after a warning).
     */
    public record StockLevel(int stock, int reserved) {
        public static final StockLevel NONE = new StockLevel(0, 0);

        public int available() {
            return Math.max(0, stock - reserved);
        }
    }

    // ---------------------------------------------------------------- the ledger

    /**
     * Adds delta (negative = out) to the stock of a variant and records it. 409 with the SKU when there is not
     * enough. A missing stock row is created (only for an increase).
     */
    public int change(Integer variantId, int delta, StockMovementType type, String reason, Integer invoiceId,
                      Integer actorAccountId) {
        return change(variantId, delta, type, reason, invoiceId, null, actorAccountId);
    }

    /** Same as above for a line of a stock document. */
    public int change(Integer variantId, int delta, StockMovementType type, String reason, Integer invoiceId,
                      Integer documentId, Integer actorAccountId) {
        if (delta == 0) {
            throw new BadRequestException("Số lượng thay đổi phải khác 0");
        }
        Inventory inventory = inventoryRepository.findForUpdate(variantId).orElse(null);
        int current = quantityOf(inventory);
        int after = current + delta;
        if (after < 0) {
            throw new ConflictException(String.format("Không đủ hàng: %s còn %d, cần %d", describe(variantId), current, -delta));
        }
        if (inventory == null) {
            inventory = Inventory.builder().variantId(variantId).build();
        }
        LocalDateTime now = now();
        inventory.setStockQuantity(after);
        inventory.setUpdatedAt(now);
        inventoryRepository.save(inventory);
        movementRepository.save(StockMovement.builder()
                .variantId(variantId)
                .changeQty(delta)
                .qtyAfter(after)
                .type(type.getCode())
                .reason(truncate(reason))
                .invoiceId(invoiceId)
                .documentId(documentId)
                .createdByAccountId(actorAccountId)
                .createdAt(now)
                .build());
        return after;
    }

    /**
     * A line of a "Phiếu nhập hàng" with its purchase price: the stock goes up like {@link #change} and the cost of
     * the variant (giá vốn) becomes the weighted average (stock before x cost before + quantity x price) / stock after.
     * A variant never bought with a price takes the purchase price; a negative or empty stock before counts as 0.
     */
    public int receive(Integer variantId, int quantity, BigDecimal unitCost, String reason, Integer documentId,
                       Integer actorAccountId) {
        if (quantity <= 0) {
            throw new BadRequestException("Số lượng nhập phải lớn hơn 0");
        }
        if (unitCost == null || unitCost.signum() <= 0) {
            throw new BadRequestException("Vui lòng nhập giá nhập của " + describe(variantId));
        }
        int before = quantityOf(inventoryRepository.findForUpdate(variantId).orElse(null));
        int after = change(variantId, quantity, StockMovementType.IMPORT, reason, null, documentId, actorAccountId);
        movementRepository.findTopByVariantIdOrderByMovementIdDesc(variantId).ifPresent(movement -> {
            movement.setUnitCost(unitCost);
            movementRepository.save(movement);
        });
        variantRepository.findById(variantId.longValue()).ifPresent(variant -> {
            variant.setCostPrice(averageCost(variant.getCostPrice(), Math.max(0, before), unitCost, quantity));
            variantRepository.save(variant);
        });
        return after;
    }

    /** Weighted average cost after receiving quantity at unitCost (rounded to the đồng). */
    static BigDecimal averageCost(BigDecimal costBefore, int stockBefore, BigDecimal unitCost, int quantity) {
        if (costBefore == null || stockBefore == 0) {
            return unitCost.setScale(0, java.math.RoundingMode.HALF_UP);
        }
        BigDecimal total = costBefore.multiply(BigDecimal.valueOf(stockBefore)).add(unitCost.multiply(BigDecimal.valueOf(quantity)));
        return total.divide(BigDecimal.valueOf((long) stockBefore + quantity), 0, java.math.RoundingMode.HALF_UP);
    }

    /**
     * Sets the counted quantity (stocktake). Same quantity: nothing is written (rejectUnchanged = true refuses it,
     * for a one-line stocktake where a reason was typed for a difference). Returns the stock before.
     */
    public int setQuantity(Integer variantId, int quantity, StockMovementType type, String reason,
                           Integer actorAccountId, Integer documentId, boolean rejectUnchanged) {
        if (quantity < 0) {
            throw new BadRequestException("Số tồn không được âm");
        }
        int current = quantityOf(inventoryRepository.findForUpdate(variantId).orElse(null));
        if (quantity == current) {
            if (rejectUnchanged) {
                throw new BadRequestException("Số lượng thực tế bằng tồn hiện tại (" + current + "), không cần điều chỉnh");
            }
        } else {
            change(variantId, quantity - current, type, reason, null, documentId, actorAccountId);
        }
        return current;
    }

    /** Shelf of a stock row (not a stock change: no movement). */
    public void updateShelf(Integer variantId, String shelfLocation) {
        Inventory row = inventoryRepository.findForUpdate(variantId)
                .orElseGet(() -> Inventory.builder().variantId(variantId).stockQuantity(0).build());
        row.setShelfLocation(shelfLocation == null || shelfLocation.isBlank() ? null : shelfLocation.trim());
        row.setUpdatedAt(now());
        inventoryRepository.save(row);
    }

    /** Stock of one variant (0 when it never had any). */
    @Transactional(readOnly = true)
    public int stockOf(Integer variantId) {
        return inventoryRepository.findByVariantId(variantId).map(Inventory::getStockQuantity).orElse(0);
    }

    // ---------------------------------------------------------------- what can be sold

    /** Stock, reserved and available of these variants (variants without stock row: 0). */
    @Transactional(readOnly = true)
    public Map<Integer, StockLevel> levels(Collection<Integer> variantIds) {
        if (variantIds == null || variantIds.isEmpty()) {
            return Map.of();
        }
        Set<Integer> ids = new TreeSet<>(variantIds);
        Map<Integer, Integer> stock = new HashMap<>();
        inventoryRepository.findByVariantIdIn(ids).forEach(row -> stock.put(row.getVariantId(), quantityOf(row)));
        Map<Integer, Integer> reserved = reservedOf(ids);
        Map<Integer, StockLevel> levels = new HashMap<>();
        for (Integer id : ids) {
            levels.put(id, new StockLevel(stock.getOrDefault(id, 0), reserved.getOrDefault(id, 0)));
        }
        return levels;
    }

    /**
     * An online order is about to be placed (or priced for good): the stock rows of its variants are locked in
     * variant order, then every quantity must fit in what is still available (stock minus the pending online orders).
     * Two customers ordering the last unit at the same time: the second one waits for the lock, then sees the first
     * order among the pending ones and is refused (409 naming the product, size / colour and what is left).
     */
    public void lockAvailable(Map<Integer, Integer> quantities) {
        if (quantities.isEmpty()) {
            return;
        }
        Map<Integer, Integer> sorted = new TreeMap<>(quantities);
        Map<Integer, Integer> stock = new HashMap<>();
        sorted.keySet().forEach(variantId ->
                stock.put(variantId, quantityOf(inventoryRepository.findForUpdate(variantId).orElse(null))));
        Map<Integer, Integer> reserved = reservedOf(sorted.keySet());
        sorted.forEach((variantId, quantity) -> {
            int available = new StockLevel(stock.get(variantId), reserved.getOrDefault(variantId, 0)).available();
            if (quantity > available) {
                throw new ConflictException(available == 0
                        ? String.format("%s đã hết hàng, vui lòng xoá khỏi đơn", describeForCustomer(variantId))
                        : String.format("%s chỉ còn %d sản phẩm có thể đặt (bạn đặt %d)", describeForCustomer(variantId),
                                available, quantity));
            }
        });
    }

    private Map<Integer, Integer> reservedOf(Collection<Integer> variantIds) {
        Map<Integer, Integer> reserved = new HashMap<>();
        for (Object[] row : inventoryRepository.reservedByVariantIds(variantIds)) {
            reserved.put(((Number) row[0]).intValue(), ((Number) row[1]).intValue());
        }
        return reserved;
    }

    // ---------------------------------------------------------------- discontinuation

    /** Units and SKUs with stock among these variants (preview of a discontinuation). */
    @Transactional(readOnly = true)
    public WriteOff stockOfVariants(Collection<Integer> variantIds) {
        if (variantIds.isEmpty()) {
            return new WriteOff(0, 0);
        }
        int skus = 0;
        int units = 0;
        for (Inventory row : inventoryRepository.findByVariantIdIn(variantIds)) {
            if (quantityOf(row) > 0) {
                skus++;
                units += row.getStockQuantity();
            }
        }
        return new WriteOff(skus, units);
    }

    /**
     * Discontinuation: the whole stock of these variants goes to 0, one 'discontinue' movement (change = -stock) per
     * stock row, rows locked in variant order.
     */
    public WriteOff writeOffVariants(Collection<Integer> variantIds, String reason, Integer actorAccountId) {
        if (variantIds.isEmpty()) {
            return new WriteOff(0, 0);
        }
        int skus = 0;
        int units = 0;
        for (Integer variantId : new TreeSet<>(variantIds)) {
            int current = quantityOf(inventoryRepository.findForUpdate(variantId).orElse(null));
            if (current > 0) {
                change(variantId, -current, StockMovementType.DISCONTINUE, reason, null, null, actorAccountId);
                skus++;
                units += current;
            }
        }
        return new WriteOff(skus, units);
    }

    // ---------------------------------------------------------------- invoices

    /**
     * Puts back the stock an invoice took (cancelled invoice): every sale movement of the invoice is reversed with type
     * cancel_restore. Goods of a SKU discontinued meanwhile are written off right after (the stock of a discontinued
     * SKU stays 0). Returns false when the invoice has no sale movement (taken before the ledger).
     */
    public boolean restoreInvoice(Integer invoiceId, String invoiceCode, Integer actorAccountId) {
        List<StockMovement> movements = movementRepository.findByInvoiceIdOrderByMovementIdAsc(invoiceId);
        // net quantity still out per variant (a restore already done is subtracted); sorted: same lock order everywhere
        Map<Integer, Integer> outstanding = new TreeMap<>();
        boolean hasSale = false;
        for (StockMovement movement : movements) {
            StockMovementType type = StockMovementType.fromCode(movement.getType()).orElse(null);
            // goods already given back at the counter (pos_return) are not outstanding any more
            if (type == null || (!type.isSale() && type != StockMovementType.CANCEL_RESTORE && type != StockMovementType.POS_RETURN)) {
                continue;
            }
            hasSale |= type.isSale();
            outstanding.merge(movement.getVariantId(), -movement.getChangeQty(), Integer::sum);
        }
        outstanding.forEach((variantId, quantity) -> {
            if (quantity > 0) {
                change(variantId, quantity, StockMovementType.CANCEL_RESTORE,
                        "Hoàn hàng hóa đơn " + invoiceCode + " (hủy / hoàn tiền)", invoiceId, actorAccountId);
                if (!isSellable(variantId)) {
                    change(variantId, -quantity, StockMovementType.DISCONTINUE,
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

    /** "Áo thun đôi Forever (size M, màu Trắng)" for the customer. */
    private String describeForCustomer(Integer variantId) {
        return variantRepository.findById(variantId.longValue())
                .map(variant -> "\"" + (variant.getProduct() == null ? variant.getSku() : variant.getProduct().getProductName())
                        + "\" (size " + variant.getSize() + ", màu " + variant.getColor() + ")")
                .orElse("Sản phẩm #" + variantId);
    }

    private static int quantityOf(Inventory row) {
        return row == null || row.getStockQuantity() == null ? 0 : row.getStockQuantity();
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
    }

    private static String truncate(String value) {
        return value == null || value.length() <= 255 ? value : value.substring(0, 255);
    }
}
