package com.lovetee.returnrequest;

import com.lovetee.checkout.dto.AdminInvoiceDetailResponse;
import com.lovetee.pos.dto.PosDtos.OrderItem;
import com.lovetee.pos.dto.PosDtos.PaymentLine;
import com.lovetee.pos.dto.PosReturnDtos.ReturnView;
import com.lovetee.returnrequest.ReturnRequestDtos.View;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/** Requests and views of the counter return flow (staff asks → admin approves → staff completes). */
public final class CounterReturnDtos {

    private CounterReturnDtos() {
    }

    /** An invoice looked up at the counter (sold at the counter or online) with what can still come back. */
    public record Lookup(Long invoiceId, String invoiceCode, boolean posInvoice, Long customerId, String customerName,
                         String customerPhone, LocalDateTime completedAt, LocalDateTime deadline, boolean returnable,
                         String reason, BigDecimal grandTotal, BigDecimal alreadyReturned, List<Line> lines,
                         List<BankChoice> bankAccounts, View openRequest, List<ReturnView> returns) {
    }

    public record Line(Long invoiceDetailId, Integer variantId, String productName, String sku, String option, int sold,
                       int returned, int returnable, boolean custom, boolean gift, BigDecimal unitValue) {
    }

    /** A verified bank account of the customer the refund can go to. */
    public record BankChoice(Integer bankAccountId, String bankName, String accountNumberMasked, String accountHolder,
                             boolean isDefault) {
    }

    @Data
    public static class LineIn {
        @NotNull(message = "Thiếu dòng hoá đơn")
        private Long invoiceDetailId;
        @NotNull(message = "Nhập số lượng")
        @Min(value = 1, message = "Số lượng tối thiểu 1")
        private Integer quantity;
        /** Torn / dirty: disposed when the return is completed, never sold again. */
        private boolean defective;
    }

    @Data
    public static class Create {
        @NotNull(message = "Thiếu hoá đơn")
        private Long invoiceId;
        @NotEmpty(message = "Chọn ít nhất một món khách trả")
        private List<@Valid LineIn> lines = new ArrayList<>();
        @NotBlank(message = "Vui lòng ghi lý do đổi / trả")
        @Size(max = 500, message = "Lý do tối đa 500 ký tự")
        private String reason;
        /** cash | bank_transfer: how money left over is given back (also when an exchange costs less). */
        @NotBlank(message = "Chọn cách hoàn tiền: tiền mặt hoặc chuyển khoản")
        private String refundMethod;
        /** A verified account of the customer, or the account typed below. */
        private Integer bankAccountId;
        @Size(max = 100, message = "Tên ngân hàng tối đa 100 ký tự")
        private String refundBankName;
        @Size(max = 30, message = "Số tài khoản tối đa 30 ký tự")
        private String refundAccountNumber;
        @Size(max = 100, message = "Tên chủ tài khoản tối đa 100 ký tự")
        private String refundAccountHolder;
        /** Exchange goods (counter invoices only), priced again when the request is completed. */
        private List<@Valid OrderItem> exchangeItems = new ArrayList<>();
        /** Buyer when the invoice has none (old walk-in sale): every counter request names its customer. */
        private Long customerId;
    }

    @Data
    public static class Complete {
        /** What the customer pays on top when the exchange goods cost more than what they give back. */
        private List<@Valid PaymentLine> payments = new ArrayList<>();
        private boolean confirmReserved;
    }

    public record Completed(View request, ReturnView returned, AdminInvoiceDetailResponse exchangeInvoice) {
    }
}
