package com.lovetee.checkout.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/** Refund slips of online orders (invoice_refunds). */
public final class InvoiceRefundDtos {

    private InvoiceRefundDtos() {
    }

    /** As the customer (and the invoice detail) shows it: the account number is masked. */
    public record RefundView(Integer refundId, String refundCode, BigDecimal amount, String method, String methodLabel,
                             String status, String statusLabel, String bankName, String accountNumber,
                             String transferReference, String reason, LocalDateTime createdAt, LocalDateTime completedAt) {
    }

    /** Admin list "Hoàn tiền về ngân hàng": the full account the shop transfers to. */
    public record AdminRefundView(Integer refundId, String refundCode, Long invoiceId, String invoiceCode,
                                  Long customerId, String customerCode, String customerName, String customerPhone,
                                  BigDecimal amount, String method, String status, String statusLabel,
                                  String bankCode, String bankName, String accountNumber, String accountHolder,
                                  String transferReference, String reason, String processedBy,
                                  LocalDateTime createdAt, LocalDateTime completedAt,
                                  String transferContent, String qrImageUrl) {
    }

    @Data
    public static class CompleteRefundRequest {
        @NotBlank(message = "Vui lòng nhập mã giao dịch ngân hàng")
        @Size(max = 100, message = "Mã giao dịch tối đa 100 ký tự")
        private String transferReference;
    }
}
