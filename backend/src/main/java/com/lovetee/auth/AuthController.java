package com.lovetee.auth;

import com.lovetee.auth.dto.AuthResponse;
import com.lovetee.auth.dto.LoginRequest;
import com.lovetee.auth.dto.RefreshTokenRequest;
import com.lovetee.auth.dto.RegisterRequest;
import com.lovetee.auth.service.AuthService;
import com.lovetee.common.response.ApiResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;

    @PostMapping("/register")
    public ApiResponse<AuthResponse> register(@Valid @RequestBody RegisterRequest request) {
        return new ApiResponse<>(true, "Đăng ký thành công", authService.register(request));
    }

    @PostMapping("/login")
    public ApiResponse<AuthResponse> login(@Valid @RequestBody LoginRequest request) {
        return new ApiResponse<>(true, "Đăng nhập thành công", authService.login(request));
    }

    @PostMapping("/refresh-token")
    public ApiResponse<AuthResponse> refreshToken(@Valid @RequestBody RefreshTokenRequest request) {
        return ApiResponse.success(authService.refreshToken(request));
    }

    /** Tokens are stateless; the client signs out by discarding them. */
    @PostMapping("/logout")
    public ApiResponse<String> logout() {
        return new ApiResponse<>(true, "Đăng xuất thành công", null);
    }
}
