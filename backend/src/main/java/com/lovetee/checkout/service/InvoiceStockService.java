package com.lovetee.checkout.service;

import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.entity.InvoiceDetail;
import com.lovetee.inventory.entity.StockMovementType;
import com.lovetee.inventory.service.InventoryService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.Map;
import java.util.TreeMap;

/**
 * Moves the stock of invoices through {@link InventoryService} (row lock, never below 0, one stock_movements row each).
 * One stock for the shop: an online invoice takes its goods when it is confirmed, a POS invoice when it is paid; a
 * cancelled invoice gets back exactly what it took.
 * Always called inside the invoice transaction, after the invoice row itself is locked (or created).
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class InvoiceStockService {

    private final InventoryService inventoryService;

    /** Online invoice confirmed: its quantities leave the stock; 409 (nothing taken) if any variant is short. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void deductForInvoice(Invoice invoice, Integer actorAccountId) {
        take(invoice, StockMovementType.ONLINE_SALE, "Xuất hàng đơn online " + invoice.getInvoiceCode(), actorAccountId);
        log.info("Stock deducted for invoice {}", invoice.getInvoiceCode());
    }

    /** POS invoice paid: its quantities leave the stock; 409 (the whole sale fails) if any is short. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void deductForPosSale(Invoice invoice, Integer actorAccountId) {
        take(invoice, StockMovementType.POS_SALE, "Bán tại quầy " + invoice.getInvoiceCode(), actorAccountId);
    }

    /**
     * Cancelled invoice: the stock it took goes back (cancel_restore). Invoices confirmed before the stock ledger
     * existed have no sale movement: their quantities are put back as they are.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void restoreForInvoice(Invoice invoice, Integer actorAccountId) {
        Integer invoiceId = invoice.getInvoiceId().intValue();
        if (inventoryService.restoreInvoice(invoiceId, invoice.getInvoiceCode(), actorAccountId)) {
            return;
        }
        quantitiesByVariant(invoice).forEach((variantId, quantity) -> inventoryService.change(variantId, quantity,
                StockMovementType.CANCEL_RESTORE, "Hoàn hàng hóa đơn " + invoice.getInvoiceCode() + " (hủy / hoàn tiền)", invoiceId,
                actorAccountId));
        log.info("Stock restored for invoice {} (no sale movement)", invoice.getInvoiceCode());
    }

    private void take(Invoice invoice, StockMovementType type, String reason, Integer actorAccountId) {
        Integer invoiceId = invoice.getInvoiceId().intValue();
        // sorted by variant id: rows are always locked in the same order, which avoids deadlocks
        quantitiesByVariant(invoice).forEach((variantId, quantity) ->
                inventoryService.change(variantId, -quantity, type, reason, invoiceId, actorAccountId));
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
