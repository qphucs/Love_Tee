package com.lovetee.myaccount.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.time.LocalDate;
import java.time.LocalDateTime;

/** Profile of the signed-in customer (/me/profile, /me/avatar, /me/email, /me/phone, /me/love-id). */
public final class ProfileDtos {

    /** Vietnamese mobile numbers: 10 digits, 03x / 05x / 07x / 08x / 09x. */
    public static final String MOBILE_PATTERN = "^0[35789]\\d{8}$";

    private ProfileDtos() {
    }

    /**
     * Email and phone are only given masked; changing them goes through /me/email and /me/phone with the password.
     * loveIdChangesLeftToday: how many more times the ID LoveTee can be changed today.
     */
    public record MyProfileView(Long customerId, String customerCode, String fullName, String emailMasked,
                                String phoneMasked, boolean hasPhone, String gender, LocalDate dob, String avatarUrl,
                                String loveId, int loveIdChangesLeftToday, int totalPoints, LocalDateTime memberSince) {
    }

    @Data
    public static class ChangeEmailRequest {
        @NotBlank(message = "Vui lòng nhập email mới")
        @Email(message = "Email không đúng định dạng")
        @Size(max = 255, message = "Email tối đa 255 ký tự")
        private String email;

        @NotBlank(message = "Vui lòng nhập mật khẩu hiện tại")
        private String currentPassword;
    }

    @Data
    public static class ChangePhoneRequest {
        @NotBlank(message = "Vui lòng nhập số điện thoại mới")
        @Pattern(regexp = MOBILE_PATTERN, message = "Số di động Việt Nam gồm 10 chữ số, bắt đầu bằng 03, 05, 07, 08 hoặc 09")
        private String phone;

        @NotBlank(message = "Vui lòng nhập mật khẩu hiện tại")
        private String currentPassword;
    }

    @Data
    public static class PasswordConfirmRequest {
        @NotBlank(message = "Vui lòng nhập mật khẩu hiện tại")
        private String currentPassword;
    }

    public record LoveIdView(String loveId, int changesLeftToday) {
    }
}
