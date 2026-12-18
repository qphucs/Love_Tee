package com.lovetee.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/** The ID token ("credential") the Google button returned to the browser. */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class GoogleLoginRequest {

    @NotBlank(message = "Thiếu thông tin đăng nhập Google")
    @Size(max = 4096, message = "Thông tin đăng nhập Google không hợp lệ")
    private String credential;
}
