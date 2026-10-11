package com.lovetee.voucher.dto.response;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/** Voucher detail of the admin: usage numbers and the invoices that used it. */
public final class AdminVoucherDtos {

    private AdminVoucherDtos() {
    }

    /** issued: records given to customers; invoiceCount / totalDiscount: invoices in effect (not cancelled, refunded). */
    public record VoucherUsageStats(long issued, long invoiceCount, BigDecimal totalDiscount) {
    }

    public record VoucherDetail(AdminVoucherResponse voucher, VoucherUsageStats stats) {
    }

    public record VoucherInvoice(Long invoiceId, String invoiceCode, String channel, String invoiceStatus, String storeName,
                                 String buyerName, String customerCode, BigDecimal discountAmount, BigDecimal grandTotal,
                                 LocalDateTime createdAt) {
    }
}
