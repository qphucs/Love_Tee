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

    /**
     * Tài khoản nhận tiền nạp ví (liên kết SePay): bank code of the bank list, number and holder. All three filled or
     * all three empty (= top-ups closed). Null fields (older clients) keep the saved account.
     */
    @Size(max = 20, message = "Mã ngân hàng tối đa 20 ký tự")
    private String bankCode;

    @Pattern(regexp = "^$|^\\d{6,19}$", message = "Số tài khoản gồm 6–19 chữ số")
    private String bankAccountNumber;

    @Size(max = 100, message = "Tên chủ tài khoản tối đa 100 ký tự")
    private String bankAccountHolder;
}
