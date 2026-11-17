package com.lovetee.myaccount.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.time.LocalDateTime;

/** Address book of the signed-in customer (/me/addresses). */
public final class AddressDtos {

    private AddressDtos() {
    }

    /** New or corrected address. provinceCode / wardCode come from GET /address/provinces(/{code}/wards). */
    @Data
    public static class AddressRequest {
        @NotBlank(message = "Vui lòng nhập tên người nhận")
        @Size(min = 2, max = 100, message = "Tên người nhận từ 2 đến 100 ký tự")
        private String recipientName;

        @NotBlank(message = "Vui lòng nhập số điện thoại người nhận")
        @Pattern(regexp = "^0\\d{9}$", message = "Số điện thoại gồm 10 chữ số và bắt đầu bằng 0")
        private String phone;

        @NotBlank(message = "Vui lòng chọn tỉnh / thành phố")
        private String provinceCode;

        @NotBlank(message = "Vui lòng chọn phường / xã")
        private String wardCode;

        @NotBlank(message = "Vui lòng nhập địa chỉ chi tiết (số nhà, tên đường...)")
        @Size(max = 200, message = "Địa chỉ chi tiết tối đa 200 ký tự")
        private String streetAddress;

        /** home | office | other */
        @Pattern(regexp = "^(home|office|other)$", message = "Nhãn địa chỉ chỉ là Nhà riêng, Công ty hoặc Khác")
        private String label;

        /** Own name of an "other" label. */
        @Size(max = 30, message = "Tên nhãn tối đa 30 ký tự")
        private String labelName;

        /** Make it the default address (the first address is always the default). */
        private Boolean isDefault;
    }

    /** Soft delete: { "isActive": false }. */
    @Data
    public static class StatusRequest {
        @NotNull(message = "Vui lòng chọn trạng thái")
        private Boolean isActive;
    }

    /**
     * One address. phone is the full number (the edit form needs it); cards show phoneMasked. needsUpdate: written
     * before the two-level units, the province / ward must be chosen again before it is used for an order.
     */
    public record AddressView(Integer addressId, String recipientName, String phone, String phoneMasked,
                              String provinceCode, String provinceName, String wardCode, String wardName,
                              String streetAddress, String fullAddress, String label, String labelName, String labelText,
                              boolean isDefault, boolean needsUpdate, LocalDateTime updatedAt) {
    }
}
