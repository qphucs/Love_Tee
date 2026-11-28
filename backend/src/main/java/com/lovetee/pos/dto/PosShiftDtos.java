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

    /**
     * expectedCash = initialCash + cashSales − cashRefunds (computed live while open, stored when closed).
     * difference = actualCash − expectedCash (closed shifts). payments: successful amounts per method (cash,
     * bank_transfer), the part of an exchange paid by goods given back is left out. totalSales: invoices of the shift
     * minus the goods given back during it.
     */
    public record ShiftView(Integer shiftId, Integer staffId, String staffName,
                            LocalDateTime openedAt, LocalDateTime closedAt, BigDecimal initialCash,
                            BigDecimal cashSales, BigDecimal cashRefunds, BigDecimal expectedCash,
                            BigDecimal actualCash, BigDecimal difference, long invoiceCount, BigDecimal totalSales,
                            Map<String, BigDecimal> payments, String note, boolean open) {
    }
}
