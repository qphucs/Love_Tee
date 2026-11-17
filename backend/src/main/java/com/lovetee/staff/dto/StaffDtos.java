package com.lovetee.staff.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.math.BigDecimal;

/** Staff detail and password reset (admin staff management). */
public final class StaffDtos {

    private StaffDtos() {
    }

    /** POS sales of the staff member (completed invoices they sold): all time and this month. */
    public record StaffSales(long invoiceCount, BigDecimal revenue, long monthInvoiceCount, BigDecimal monthRevenue) {
    }

    public record StaffDetail(StaffResponse staff, StaffSales sales) {
    }

    /** The admin sets a new password for the staff member (told to them in person). */
    @Data
    public static class ResetPasswordRequest {
        @NotBlank(message = "Vui lòng nhập mật khẩu mới")
        @Size(min = 6, max = 100, message = "Mật khẩu tối thiểu 6 ký tự")
        private String newPassword;

        @NotBlank(message = "Vui lòng nhập lại mật khẩu mới")
        private String confirmPassword;
    }
}
