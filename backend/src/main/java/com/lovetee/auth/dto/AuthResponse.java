package com.lovetee.auth.dto;

import com.lovetee.account.dto.CurrentUserResponse;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AuthResponse {
    private String accessToken;
    private String refreshToken;
    private String tokenType;
    /** Access token lifetime in milliseconds. */
    private long expiresIn;
    private CurrentUserResponse user;
}
