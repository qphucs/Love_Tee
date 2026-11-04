package com.lovetee.customer.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Past;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/** Customers seen by the staff (/api/v1/staff/customers) and the admin (/api/v1/admin/customers). */
public final class CustomerDtos {

    private CustomerDtos() {
    }

    /**
     * One customer of the list. orderCount: invoices not cancelled / refunded; totalSpent: grand total of the completed and
     * paid invoices. hasAccount = online customer (can sign in). adminAccount = the customer profile of an admin (the
     * admin also shops): shown as "Tài khoản quản trị" and never locked from the customer pages.
     */
    /* partnerId / partnerName / loveDays: the active couple (love days since anniversary_date, as the customer sees them on the
     * web); null when single. */
    public record CustomerSummary(Long customerId, String customerCode, String fullName, String phone, String email,
                                  String gender, LocalDate dob, Integer totalPoints, String status, boolean hasAccount,
                                  boolean adminAccount,
                                  long orderCount, BigDecimal totalSpent, LocalDateTime createdAt,
                                  LocalDateTime updatedAt, Long partnerId, String partnerName, Long loveDays) {
    }

    public record CustomerInvoice(Long invoiceId, String invoiceCode, String invoiceChannel, String invoiceStatus,
                                  String paymentStatus, BigDecimal grandTotal, LocalDateTime createdAt) {
    }

    public record CustomerAddressView(Integer addressId, String recipientName, String phone, String streetAddress,
                                      boolean isDefault) {
    }

    /** The voucher of a customer (own or shared with the couple) still usable. */
    public record CustomerVoucherView(Integer customerVoucherId, String code, String title, String summary,
                                      String source, boolean sharedWithCouple, LocalDateTime expiresAt) {
    }

    /**
     * The couple (active, or an invitation waiting) the customer is in. Active couple only: loveDays (since anniversary_date)
     * and the next Love Milestone (its name, its day and how many days are left).
     */
    public record CustomerCoupleView(Integer coupleId, String coupleName, String status, Long partnerId, String partnerName,
                                     String partnerCode, Integer sharedPoints, LocalDateTime pairedAt,
                                     LocalDate anniversaryDate, Long loveDays, String nextMilestoneName,
                                     Integer nextMilestoneDays, Long daysToNextMilestone, List<SizeCount> partnerSizes) {
    }

    /** A size the customer bought, with the units bought (orders not cancelled / refunded), most bought first. */
    public record SizeCount(String size, long quantity) {
    }

    /**
     * Detail; the invoices are read page by page with GET .../{id}/invoices. usualSizes: the sizes the customer buys
     * (the counter suggests them, and the partner's ones for "Mua cho người ấy").
     */
    public record CustomerDetail(CustomerSummary customer, List<CustomerAddressView> addresses,
                                 List<CustomerVoucherView> vouchers, CustomerCoupleView couple, List<SizeCount> usualSizes) {
    }

    /** New customer without an account (counter or admin). The code is generated (CUS000001). */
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

        @Past(message = "Ngày sinh phải trước hôm nay")
        private LocalDate dob;
    }

    /**
     * Correction of a customer. Staff change the name and the phone only; the admin also the email (customers
     * without an account: the email of an online customer is the sign-in email), the gender and the date of birth.
     * Points are never edited by hand.
     */
    @Data
    public static class UpdateRequest {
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

        @Past(message = "Ngày sinh phải trước hôm nay")
        private LocalDate dob;
    }

    /** Admin: lock (blocked) or unlock (active) a customer. */
    @Data
    public static class StatusRequest {
        @NotBlank(message = "Vui lòng chọn trạng thái")
        @Pattern(regexp = "^(active|blocked)$", message = "Trạng thái chỉ là active hoặc blocked")
        private String status;
    }
}
