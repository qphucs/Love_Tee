package com.lovetee.checkout.service;

import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.entity.InvoiceDetail;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.store.Store;
import com.lovetee.store.StoreInventory;
import com.lovetee.store.StoreInventoryRepository;
import com.lovetee.store.StoreRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.Map;
import java.util.TreeMap;

/**
 * Moves stock of online invoices in and out of the warehouse (stores.is_warehouse = 1).
 * Inventory rows are read with a pessimistic lock, so two invoices cannot take the same units.
 * Always called inside the status-change transaction, after the invoice row itself is locked.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class InvoiceStockService {

    private final StoreRepository storeRepository;
    private final StoreInventoryRepository inventoryRepository;

    /** Takes the invoice quantities out of the warehouse; 409 if any variant does not have enough stock. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void deductForInvoice(Invoice invoice) {
        Store warehouse = findWarehouse();
        // Sorted by variant id: rows are always locked in the same order, which avoids deadlocks.
        Map<Integer, Integer> quantities = quantitiesByVariant(invoice);
        for (Map.Entry<Integer, Integer> line : quantities.entrySet()) {
            StoreInventory inventory = inventoryRepository.findForUpdate(warehouse.getStoreId(), line.getKey())
                    .orElse(null);
            int available = inventory == null || inventory.getStockQuantity() == null ? 0 : inventory.getStockQuantity();
            if (available < line.getValue()) {
                throw new ConflictException(String.format(
                        "Kho \"%s\" không đủ hàng cho biến thể #%d: cần %d, còn %d",
                        warehouse.getStoreName(), line.getKey(), line.getValue(), available));
            }
            inventory.setStockQuantity(available - line.getValue());
            inventoryRepository.save(inventory);
        }
        log.info("Stock deducted for invoice {} from store {}: {}", invoice.getInvoiceCode(), warehouse.getStoreCode(), quantities);
    }

    /** Puts the invoice quantities back into the warehouse (cancelled after confirmation). */
    @Transactional(propagation = Propagation.MANDATORY)
    public void restoreForInvoice(Invoice invoice) {
        Store warehouse = findWarehouse();
        Map<Integer, Integer> quantities = quantitiesByVariant(invoice);
        for (Map.Entry<Integer, Integer> line : quantities.entrySet()) {
            StoreInventory inventory = inventoryRepository.findForUpdate(warehouse.getStoreId(), line.getKey())
                    .orElseGet(() -> StoreInventory.builder()
                            .storeId(warehouse.getStoreId())
                            .variantId(line.getKey())
                            .stockQuantity(0)
                            .build());
            int current = inventory.getStockQuantity() == null ? 0 : inventory.getStockQuantity();
            inventory.setStockQuantity(current + line.getValue());
            inventoryRepository.save(inventory);
        }
        log.info("Stock restored for invoice {} to store {}: {}", invoice.getInvoiceCode(), warehouse.getStoreCode(), quantities);
    }

    private Store findWarehouse() {
        return storeRepository.findFirstByIsWarehouseTrueAndIsActiveTrueOrderByStoreIdAsc()
                .orElseThrow(() -> new ConflictException("Chưa có kho hàng đang hoạt động để xuất/nhập hàng"));
    }

    /** Total quantity per variant (a custom couple set may contain the same variant twice). */
    static Map<Integer, Integer> quantitiesByVariant(Invoice invoice) {
        Map<Integer, Integer> quantities = new TreeMap<>();
        for (InvoiceDetail detail : invoice.getDetails()) {
            if (detail.getVariant() == null) {
                // Bundle lines: bundles are not sold online yet, so there is no bundle stock to move.
                log.warn("Invoice {} line {} has no variant; stock not moved", invoice.getInvoiceCode(), detail.getInvoiceDetailId());
                continue;
            }
            quantities.merge(detail.getVariant().getVariantId().intValue(), detail.getQuantity(), Integer::sum);
        }
        return quantities;
    }
}
