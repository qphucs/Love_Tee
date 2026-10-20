package com.lovetee.shop;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

/** PUT /admin/store-settings. Empty phone / email / address / footer = not shown. */
@Data
public class StoreSettingsRequest {

    @NotBlank(message = "Vui lòng nhập tên cửa hàng")
    @Size(max = 100, message = "Tên cửa hàng tối đa 100 ký tự")
    private String storeName;

    @Pattern(regexp = "^$|^0\\d{9,10}$", message = "Số điện thoại gồm 10–11 chữ số và bắt đầu bằng 0")
    private String phone;

    @Email(message = "Email không đúng định dạng")
    @Size(max = 255, message = "Email tối đa 255 ký tự")
    private String email;

    @Size(max = 500, message = "Địa chỉ tối đa 500 ký tự")
    private String address;

    @Size(max = 255, message = "Lời cảm ơn trên hoá đơn tối đa 255 ký tự")
    private String receiptFooter;
}
