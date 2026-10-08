package com.lovetee.checkout.service;

import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.entity.InvoiceDetail;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.inventory.entity.StockMovementType;
import com.lovetee.inventory.service.InventoryService;
import com.lovetee.store.Store;
import com.lovetee.store.StoreRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.Map;
import java.util.TreeMap;

/**
 * Moves the stock of invoices through {@link InventoryService} (row lock, never below 0, one stock_movements row each):
 * an online invoice takes its stock from the warehouse (stores.is_warehouse = 1) when it is confirmed, a POS invoice
 * from the store of the counter when it is paid; a cancelled invoice gets back exactly what it took.
 * Always called inside the invoice transaction, after the invoice row itself is locked (or created).
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class InvoiceStockService {

    private final StoreRepository storeRepository;
    private final InventoryService inventoryService;

    /** Online invoice confirmed: its quantities leave the warehouse; 409 (nothing taken) if any variant is short. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void deductForInvoice(Invoice invoice, Integer actorAccountId) {
        Store warehouse = findWarehouse();
        take(invoice, warehouse.getStoreId(), StockMovementType.ONLINE_SALE,
                "Xuất kho đơn online " + invoice.getInvoiceCode(), actorAccountId);
        log.info("Stock deducted for invoice {} from store {}", invoice.getInvoiceCode(), warehouse.getStoreCode());
    }

    /** POS invoice paid: its quantities leave the store of the counter; 409 (the whole sale fails) if any is short. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void deductForPosSale(Invoice invoice, Integer storeId, Integer actorAccountId) {
        take(invoice, storeId, StockMovementType.POS_SALE, "Bán tại quầy " + invoice.getInvoiceCode(), actorAccountId);
    }

    /**
     * Cancelled invoice: the stock it took goes back where it came from (cancel_restore). Invoices confirmed before
     * the stock ledger existed have no sale movement: their quantities go back to the warehouse.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void restoreForInvoice(Invoice invoice, Integer actorAccountId) {
        Integer invoiceId = invoice.getInvoiceId().intValue();
        if (inventoryService.restoreInvoice(invoiceId, invoice.getInvoiceCode(), actorAccountId)) {
            return;
        }
        Store warehouse = findWarehouse();
        quantitiesByVariant(invoice).forEach((variantId, quantity) -> inventoryService.change(warehouse.getStoreId(),
                variantId, quantity, StockMovementType.CANCEL_RESTORE, "Hoàn kho do hủy hóa đơn " + invoice.getInvoiceCode(),
                invoiceId, actorAccountId));
        log.info("Stock restored for invoice {} to store {} (no sale movement)", invoice.getInvoiceCode(), warehouse.getStoreCode());
    }

    private void take(Invoice invoice, Integer storeId, StockMovementType type, String reason, Integer actorAccountId) {
        Integer invoiceId = invoice.getInvoiceId().intValue();
        // sorted by variant id: rows are always locked in the same order, which avoids deadlocks
        quantitiesByVariant(invoice).forEach((variantId, quantity) ->
                inventoryService.change(storeId, variantId, -quantity, type, reason, invoiceId, actorAccountId));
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
                // Bundle lines: bundles are not sold yet, so there is no bundle stock to move.
                log.warn("Invoice {} line {} has no variant; stock not moved", invoice.getInvoiceCode(), detail.getInvoiceDetailId());
                continue;
            }
            quantities.merge(detail.getVariant().getVariantId().intValue(), detail.getQuantity(), Integer::sum);
        }
        return quantities;
    }
}
