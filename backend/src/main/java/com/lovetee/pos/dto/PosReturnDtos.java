package com.lovetee.pos.dto;

import com.lovetee.checkout.dto.AdminInvoiceDetailResponse;
import com.lovetee.pos.dto.PosDtos.OrderItem;
import com.lovetee.pos.dto.PosDtos.PaymentLine;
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

/** Returns and exchanges at the counter (đổi / trả hàng). */
public final class PosReturnDtos {

    private PosReturnDtos() {
    }

    /**
     * What can still be given back of an invoice. returnable = false with reason when the invoice cannot be returned
     * (not a counter invoice, not completed, refunded, past the deadline). unitValue = price of one unit minus its
     * share of the invoice discount (what the customer really paid for it).
     */
    public record ReturnableInvoice(Long invoiceId, String invoiceCode, Long customerId, String buyerName,
                                    LocalDateTime completedAt, LocalDateTime deadline, boolean returnable, String reason,
                                    BigDecimal grandTotal, BigDecimal alreadyReturned, List<ReturnableLine> lines,
                                    List<ReturnView> returns) {
    }

    public record ReturnableLine(Long invoiceDetailId, Integer variantId, String productName, String sku, String option,
                                 int sold, int returned, int returnable, BigDecimal unitPrice, BigDecimal unitValue) {
    }

    @Data
    public static class ReturnLineRequest {
        @NotNull(message = "Thiếu dòng hoá đơn")
        private Long invoiceDetailId;

        @NotNull(message = "Vui lòng nhập số lượng trả")
        @Min(value = 1, message = "Số lượng trả phải lớn hơn 0")
        private Integer quantity;

        /** Torn, dirty or broken: the units come back and leave at once as disposed (never sold again). */
        private boolean defective;
    }

    /**
     * A return (exchangeItems empty: the money is given back by refundMethod) or an exchange (exchangeItems = goods
     * taken instead: a new invoice paid first by the value of the goods given back, payments cover the rest; when the
     * new goods cost less, the difference is given back by refundMethod).
     */
    @Data
    public static class ReturnRequest {
        @NotNull(message = "Thiếu hoá đơn")
        private Long invoiceId;

        @NotEmpty(message = "Chọn ít nhất một món khách trả")
        private List<@Valid ReturnLineRequest> lines = new ArrayList<>();

        @NotBlank(message = "Vui lòng ghi lý do đổi / trả")
        @Size(max = 255, message = "Lý do tối đa 255 ký tự")
        private String reason;

        /** cash | bank_transfer: how the money given back leaves the shop. */
        private String refundMethod;

        /** bank_transfer: the customer's account; the admin transfers later and enters the bank reference. */
        @Size(max = 100, message = "Tên ngân hàng tối đa 100 ký tự")
        private String refundBankName;

        @Size(max = 30, message = "Số tài khoản tối đa 30 ký tự")
        private String refundAccountNumber;

        @Size(max = 100, message = "Tên chủ tài khoản tối đa 100 ký tự")
        private String refundAccountHolder;

        private List<@Valid OrderItem> exchangeItems = new ArrayList<>();

        private List<@Valid PaymentLine> payments = new ArrayList<>();

        /** The seller confirmed taking goods held for pending online orders (as for a sale). */
        private boolean confirmReserved;

        /** No payments given: the customer pays the exchange difference (today's prices) in cash. */
        private boolean differenceInCash;

        /** Buyer of the exchange invoice when the original sale had none (old walk-in invoices). */
        private Long customerId;
    }

    public record ReturnLineView(String sku, String productName, String option, int quantity, BigDecimal returnedValue) {
    }

    /** A return of an invoice: what came back, what went out (exchange invoice) and the money given back. */
    public record ReturnView(Integer returnId, String returnCode, LocalDateTime createdAt, String staffName,
                             BigDecimal returnedValue, BigDecimal refundAmount, String refundMethod,
                             String exchangeInvoiceCode, String reason, List<ReturnLineView> lines) {
    }

    /** Result: the return and, for an exchange, the new invoice (for its receipt). */
    public record ReturnResult(ReturnView returned, AdminInvoiceDetailResponse exchangeInvoice) {
    }

    // ---------------------------------------------------------------- online orders (admin)

    /**
     * An online order that came back (part or all of it). unitValue includes the line's share of the custom print fee
     * and of the discount; shippingFee can be given back once (shippingRefunded = already given back).
     */
    public record OnlineReturnable(Long invoiceId, String invoiceCode, Long customerId, String buyerName,
                                   LocalDateTime completedAt, LocalDateTime deadline, boolean returnable, String reason,
                                   BigDecimal grandTotal, BigDecimal shippingFee, boolean shippingRefunded,
                                   BigDecimal alreadyReturned, List<OnlineReturnableLine> lines, List<ReturnView> returns) {
    }

    public record OnlineReturnableLine(Long invoiceDetailId, Integer variantId, String productName, String sku,
                                       String option, int sold, int returned, int returnable, boolean custom,
                                       boolean gift, BigDecimal unitPrice, BigDecimal unitValue) {
    }

    /**
     * The goods of an online order the shop received back. refundMethod wallet = Ví LoveTee at once; bank_transfer =
     * to a verified account of the customer (refundBankAccountId), the slip waits for the transfer unless the bank
     * reference is given. refundShipping: the shipping fee too (the shop was at fault). shopFault: required for custom
     * shirts (their print fee is given back with them).
     */
    @Data
    public static class OnlineReturnRequest {
        @NotEmpty(message = "Chọn ít nhất một món khách trả")
        private List<@Valid ReturnLineRequest> lines = new ArrayList<>();

        @NotBlank(message = "Vui lòng ghi lý do trả hàng")
        @Size(max = 255, message = "Lý do tối đa 255 ký tự")
        private String reason;

        @NotBlank(message = "Chọn cách hoàn tiền")
        private String refundMethod;

        private Integer refundBankAccountId;

        @Size(max = 100, message = "Mã giao dịch tối đa 100 ký tự")
        private String refundTransferReference;

        private boolean refundShipping;

        private boolean shopFault;
    }
}
