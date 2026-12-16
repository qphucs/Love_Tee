package com.lovetee.checkout.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/**
 * GET /admin/invoices/{invoiceId} and GET /staff/invoices/{invoiceId}: the invoice (lines, totals, timeline), its
 * customer, store and seller (POS), vouchers, payments and the statuses it may move to for the signed-in account.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AdminInvoiceDetailResponse {
    private InvoiceDetailResponse invoice;
    private Customer customer;
    private Store store;
    private Seller seller;
    private Integer shiftId;
    private List<Voucher> vouchers;
    private List<Payment> payments;
    /** Statuses the invoice may move to now; the UI shows one button per entry (refund only for the admin). */
    private List<StatusOption> allowedNextStatuses;
    /** Carriers to pick from when the order moves to shipping (the tracking code is generated). */
    private List<ShippingCarrierOption> shippingCarriers;
    /** Wish printed on the receipt when the customer is in a couple ("Chúc Thư & Huy sắp tròn 3 năm yêu!"); else null. */
    private String loveNote;
    /** Returns / exchanges made at the counter on this invoice (pos_returns), oldest first. */
    private List<ReturnSummary> returns;
    /** Admin, delivered online order still in the return window: the "Trả hàng" button. */
    private boolean canReturnItems;

    /** staffName: who made it; exchangeInvoiceCode: the invoice of the new goods (exchange); lines: what came back. */
    public record ReturnSummary(String returnCode, java.time.LocalDateTime createdAt, BigDecimal returnedValue,
                                BigDecimal refundAmount, String refundMethod, Integer exchangeInvoiceId, String reason,
                                String staffName, String exchangeInvoiceCode, List<ReturnLine> lines) {
    }

    /** invoiceDetailId: the invoice line the units came from ("đã trả x/y" on that line). */
    public record ReturnLine(Long invoiceDetailId, String sku, String productName, String option, int quantity,
                             BigDecimal returnedValue) {
    }

    public record Customer(Long customerId, String customerCode, String fullName, String phone, String email) {
    }

    /** The one shop (store_settings), printed on the counter receipt. */
    public record Store(String storeName, String address, String phone, String email, String receiptFooter) {
    }

    public record Seller(Integer staffId, String staffCode, String fullName) {
    }

    /** label: "LOVE10 - Giảm 10%" (printed on the receipt). */
    public record Voucher(String code, String title, String discountType, BigDecimal discountAmount, String label) {
    }

    public record Payment(Long paymentTransactionId, String method, BigDecimal amount, BigDecimal cashGiven,
                          BigDecimal changeAmount, String status, LocalDateTime paidAt, String note) {
    }

    /** code is what PATCH carrierName takes; label is shown to the shop and the customer. */
    public record ShippingCarrierOption(String code, String label) {
    }

    /** needsShipment: a carrier is required (the tracking code is generated); needsReason: a note is required (cancel, refund). */
    public record StatusOption(String code, String label, boolean needsShipment, boolean needsReason) {
    }
}
