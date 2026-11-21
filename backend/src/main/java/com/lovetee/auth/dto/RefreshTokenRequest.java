package com.lovetee.auth.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class RefreshTokenRequest {

    @NotBlank(message = "Thiếu refresh token")
    private String refreshToken;
}
