package com.lovetee.customer.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/** Customers seen by the store team (/api/v1/staff/customers) and the admin (/api/v1/admin/customers). */
public final class CustomerDtos {

    private CustomerDtos() {
    }

    public record CustomerSummary(Long customerId, String customerCode, String fullName, String phone, String email,
                                  Integer totalPoints, String status, boolean hasAccount, LocalDateTime createdAt) {
    }

    public record CustomerInvoice(Long invoiceId, String invoiceCode, String invoiceChannel, String invoiceStatus,
                                  String paymentStatus, BigDecimal grandTotal, LocalDateTime createdAt) {
    }

    /** invoiceCount / totalSpent: invoices still in effect (not cancelled or refunded) visible to the viewer. */
    public record CustomerDetail(CustomerSummary customer, String gender, LocalDate dob, long invoiceCount,
                                 BigDecimal totalSpent, List<CustomerInvoice> invoices) {
    }

    /** New customer at the counter (no account). */
    @Data
    public static class CreateRequest {
        @NotBlank(message = "Vui lòng nhập họ tên khách hàng")
        @Size(max = 100, message = "Họ tên tối đa 100 ký tự")
        private String fullName;

        @NotBlank(message = "Vui lòng nhập số điện thoại")
        @Pattern(regexp = "^0[0-9]{9}$", message = "Số điện thoại gồm 10 chữ số và bắt đầu bằng 0")
        private String phone;

        @Size(max = 255, message = "Email tối đa 255 ký tự")
        @Pattern(regexp = "^$|^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", message = "Email không hợp lệ")
        private String email;

        @Pattern(regexp = "^$|^(male|female|other)$", message = "Giới tính không hợp lệ")
        private String gender;
    }

    /** The store team may correct the name and the phone only. */
    @Data
    public static class UpdateRequest {
        @NotBlank(message = "Vui lòng nhập họ tên khách hàng")
        @Size(max = 100, message = "Họ tên tối đa 100 ký tự")
        private String fullName;

        @NotBlank(message = "Vui lòng nhập số điện thoại")
        @Pattern(regexp = "^0[0-9]{9}$", message = "Số điện thoại gồm 10 chữ số và bắt đầu bằng 0")
        private String phone;
    }

    /** Admin: lock (blocked) or unlock (active) a customer. */
    @Data
    public static class StatusRequest {
        @NotBlank(message = "Vui lòng chọn trạng thái")
        @Pattern(regexp = "^(active|blocked)$", message = "Trạng thái chỉ là active hoặc blocked")
        private String status;
    }
}
