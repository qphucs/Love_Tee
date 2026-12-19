package com.lovetee.pos.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Map;

/** Cash-desk shifts of the counter: open, close (count the drawer), history. */
public final class PosShiftDtos {

    private PosShiftDtos() {
    }

    @Data
    public static class OpenShiftRequest {
        @NotNull(message = "Vui lòng nhập tiền mặt đầu ca")
        @DecimalMin(value = "0", message = "Tiền mặt đầu ca không được âm")
        @DecimalMax(value = "1000000000", message = "Tiền mặt đầu ca quá lớn")
        private BigDecimal initialCash;
    }

    @Data
    public static class CloseShiftRequest {
        @NotNull(message = "Vui lòng nhập tiền mặt thực tế")
        @DecimalMin(value = "0", message = "Tiền mặt thực tế không được âm")
        @DecimalMax(value = "1000000000", message = "Tiền mặt thực tế quá lớn")
        private BigDecimal actualCash;

        @Size(max = 1000, message = "Ghi chú tối đa 1000 ký tự")
        private String note;
    }

    /** Cash put into ("in") or taken out of ("out") the drawer without an invoice, with its reason. */
    @Data
    public static class CashMovementRequest {
        @NotNull(message = "Vui lòng chọn thu hay chi")
        @jakarta.validation.constraints.Pattern(regexp = "in|out", message = "Loại phải là thu (in) hoặc chi (out)")
        private String type;

        @NotNull(message = "Vui lòng nhập số tiền")
        @DecimalMin(value = "1000", message = "Số tiền tối thiểu 1.000đ")
        @DecimalMax(value = "100000000", message = "Số tiền quá lớn")
        private BigDecimal amount;

        @jakarta.validation.constraints.NotBlank(message = "Vui lòng ghi lý do")
        @Size(max = 200, message = "Lý do tối đa 200 ký tự")
        private String reason;
    }

    public record CashMovementView(Integer movementId, Integer shiftId, String type, BigDecimal amount, String reason,
                                   String createdByName, LocalDateTime createdAt) {
    }

    /** An invoice of the shift (every status), newest first. customerName: receiver or customer, null for a walk-in. */
    public record ShiftInvoice(Long invoiceId, String invoiceCode, LocalDateTime createdAt, String customerName,
                               BigDecimal grandTotal, String invoiceStatus, String paymentStatus) {
    }

    /** A row of the shift report: name, quantity (units, or invoices for payments and vouchers), amount. */
    public record ReportLine(String name, long quantity, BigDecimal amount) {
    }

    /**
     * "Báo cáo chốt ca". invoices / grossSales / averageInvoice: invoices of the shift still in effect (grossSales −
     * shift.totalSales = goods given back for returns during the shift). saleDiscount: sale prices
     * against list prices (chương trình giảm giá); voucherDiscount: vouchers. payments: per method, quantity = invoices.
     * categories / products: units and line totals sold (before vouchers); vouchers: quantity = invoices.
     */
    public record ShiftReport(ShiftView shift, long invoices, BigDecimal grossSales, BigDecimal averageInvoice, BigDecimal saleDiscount,
                              BigDecimal voucherDiscount, java.util.List<ReportLine> payments,
                              java.util.List<ReportLine> categories, java.util.List<ReportLine> products,
                              java.util.List<ReportLine> vouchers, java.util.List<CashMovementView> cashMovements,
                              java.util.List<ShiftInvoice> invoiceList) {
    }

    /**
     * expectedCash = initialCash + cashSales − cashRefunds + cashIn − cashOut (computed live while open, stored when
     * closed). cashIn / cashOut: cash put into / taken out of the drawer without an invoice ("thu / chi trong ca").
     * difference = actualCash − expectedCash (closed shifts). payments: successful amounts per method (cash,
     * bank_transfer), the part of an exchange paid by goods given back is left out. totalSales: invoices of the shift
     * minus the goods given back during it.
     */
    public record ShiftView(Integer shiftId, Integer staffId, String staffName,
                            LocalDateTime openedAt, LocalDateTime closedAt, BigDecimal initialCash,
                            BigDecimal cashSales, BigDecimal cashRefunds, BigDecimal cashIn, BigDecimal cashOut,
                            BigDecimal expectedCash,
                            BigDecimal actualCash, BigDecimal difference, long invoiceCount, BigDecimal totalSales,
                            Map<String, BigDecimal> payments, String note, boolean open) {
    }
}
