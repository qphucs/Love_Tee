package com.lovetee.checkout.entity;

import java.util.Arrays;
import java.util.Optional;

/** invoices.invoice_status (CK_invoices_status). The entity keeps the lowercase code as a String. */
public enum InvoiceStatus {
    PENDING("pending", "Chờ xác nhận"),
    CONFIRMED("confirmed", "Đã xác nhận"),
    PROCESSING("processing", "Đang xử lý"),
    SHIPPING("shipping", "Đang giao"),
    COMPLETED("completed", "Hoàn thành"),
    CANCELLED("cancelled", "Đã hủy"),
    REFUNDED("refunded", "Đã hoàn tiền");

    private final String code;
    private final String label;

    InvoiceStatus(String code, String label) {
        this.code = code;
        this.label = label;
    }

    public String getCode() {
        return code;
    }

    public String getLabel() {
        return label;
    }

    public static Optional<InvoiceStatus> fromCode(String code) {
        return Arrays.stream(values()).filter(status -> status.code.equalsIgnoreCase(code)).findFirst();
    }

    /**
     * An invoice is "in effect" unless it was cancelled or refunded.
     * Used by custom requests: a request with an invoice in effect cannot be invoiced or cancelled again.
     */
    public static boolean isInEffect(String code) {
        return code != null && !CANCELLED.code.equalsIgnoreCase(code) && !REFUNDED.code.equalsIgnoreCase(code);
    }
}
