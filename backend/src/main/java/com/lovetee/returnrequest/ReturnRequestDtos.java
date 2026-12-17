package com.lovetee.returnrequest;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

public final class ReturnRequestDtos {

    private ReturnRequestDtos() {
    }

    @Data
    public static class Create {
        @NotEmpty(message = "Chọn ít nhất một món muốn trả")
        private List<@Valid Item> lines = new ArrayList<>();

        /** defective | wrong_item | change_mind */
        @NotBlank(message = "Chọn lý do trả hàng")
        private String reasonType;

        @NotBlank(message = "Vui lòng mô tả lý do")
        @Size(max = 255, message = "Lý do tối đa 255 ký tự")
        private String reason;

        @NotBlank(message = "Chọn nơi nhận tiền hoàn")
        private String refundMethod;

        private Integer refundBankAccountId;
    }

    @Data
    public static class Item {
        @NotNull(message = "Thiếu dòng hoá đơn")
        private Long invoiceDetailId;

        @NotNull(message = "Vui lòng nhập số lượng")
        @Min(value = 1, message = "Số lượng phải lớn hơn 0")
        private Integer quantity;
    }

    public record RejectRequest(@NotBlank(message = "Vui lòng ghi lý do từ chối")
                                @Size(max = 255, message = "Lý do tối đa 255 ký tự") String reason) {
    }

    /** What the customer sees on an order: can a request be sent, the lines that can come back, the latest request. */
    public record CustomerState(boolean eligible, String reason, LocalDateTime deadline, List<Choice> lines,
                                View request) {
    }

    public record Choice(Long invoiceDetailId, String productName, String option, int returnable, boolean custom,
                         BigDecimal unitValue) {
    }

    public record ViewLine(Long invoiceDetailId, String productName, String option, int quantity, boolean defective) {
    }

    public record View(Integer requestId, String requestCode, Long invoiceId, String invoiceCode, String customerName,
                       String customerPhone, String status, String statusLabel, String reasonType, String reasonTypeLabel,
                       String reason, String refundMethod, Integer bankAccountId, String rejectReason,
                       LocalDateTime createdAt, List<ViewLine> lines, int imageCount, RefundInfo refund,
                       String channel, String createdBy, String refundBankName, String refundAccountNumber,
                       String refundAccountHolder, List<ExchangeView> exchangeItems, String processedBy,
                       String completedBy, LocalDateTime completedAt, boolean posInvoice) {
    }

    /** A product the customer takes in exchange (counter requests); priced again when the request is completed. */
    public record ExchangeView(Integer variantId, String sku, String productName, String option, int quantity,
                               BigDecimal currentPrice) {
    }

    /** The refund of a received return: a bank one waits until the shop transferred it. Null before the goods came back. */
    public record RefundInfo(Integer refundId, String refundCode, java.math.BigDecimal amount, String method,
                             String status, String statusLabel) {
    }
}
