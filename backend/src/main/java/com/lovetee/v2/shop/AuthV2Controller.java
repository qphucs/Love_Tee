package com.lovetee.v2.shop;

import com.lovetee.account.dto.ChangePasswordRequest;
import com.lovetee.account.dto.CurrentUserResponse;
import com.lovetee.account.dto.UpdateProfileRequest;
import com.lovetee.account.service.AccountService;
import com.lovetee.auth.dto.AuthResponse;
import com.lovetee.auth.dto.GoogleConfigResponse;
import com.lovetee.auth.dto.GoogleLoginRequest;
import com.lovetee.auth.service.GoogleIdentityVerifier;
import com.lovetee.auth.dto.LoginRequest;
import com.lovetee.auth.dto.RefreshTokenRequest;
import com.lovetee.auth.dto.RegisterRequest;
import com.lovetee.auth.service.AuthService;
import com.lovetee.auth.service.LoginAttemptLimiter;
import com.lovetee.common.response.ApiVersion;
import com.lovetee.common.util.SecurityUtils;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import io.swagger.v3.oas.annotations.responses.ApiResponse;

/** API v2: sign up / in, tokens and the signed-in account. Same services as v1 (AuthController, MeController). */
@Tag(name = ApiDocGroups.AUTH, description = ApiDocGroups.AUTH_DESC)
@RestController
@RequestMapping(ApiVersion.V2)
@RequiredArgsConstructor
public class AuthV2Controller {

    private final AuthService authService;
    private final LoginAttemptLimiter loginLimiter;
    private final GoogleIdentityVerifier googleVerifier;
    private final AccountService accountService;
    private final SecurityUtils securityUtils;

    /** 201: the customer account is created and signed in (same tokens as a login). */
    @Operation(summary = "Đăng ký tài khoản khách hàng",
            description = "201 + Location /api/v2/me, trả token như đăng nhập. v1: POST /auth/register",
            responses = {@ApiResponse(responseCode = "201", description = "Đã tạo (header Location trỏ tới tài nguyên mới)")})
    @PostMapping("/auth/register")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest request) {
        return ResponseEntity.created(URI.create(ApiVersion.V2 + "/me")).body(authService.register(request));
    }

    @Operation(summary = "Đăng nhập",
            description = "429 khi sai quá 5 lần trong 15 phút (theo email) hoặc 20 lần (theo IP). v1: POST /auth/login")
    @PostMapping("/auth/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest request, HttpServletRequest http) {
        return loginLimiter.attempt(request.getEmail(), http, () -> authService.login(request));
    }

    @Operation(summary = "Đăng nhập / đăng ký bằng Google",
            description = "Gửi credential (ID token) do nút Google trả về; trả token như đăng nhập. v1: POST /auth/google")
    @PostMapping("/auth/google")
    public AuthResponse google(@Valid @RequestBody GoogleLoginRequest request, HttpServletRequest http) {
        return loginLimiter.attempt("google@" + loginLimiter.clientIp(http), http,
                () -> authService.loginWithGoogle(request.getCredential()));
    }

    @Operation(summary = "Cấu hình nút Google", description = "enabled = false thì ẩn nút. v1: GET /auth/google/config")
    @GetMapping("/auth/google/config")
    public GoogleConfigResponse googleConfig() {
        return new GoogleConfigResponse(googleVerifier.enabled(), googleVerifier.clientId());
    }

    @Operation(summary = "Làm mới access token",
            description = "Đổi tên từ refresh-token. v1: POST /auth/refresh-token")
    @PostMapping("/auth/refresh")
    public AuthResponse refresh(@Valid @RequestBody RefreshTokenRequest request) {
        return authService.refreshToken(request);
    }

    /** Tokens are stateless: the client signs out by discarding them. */
    @Operation(summary = "Đăng xuất",
            description = "204. v1: POST /auth/logout")
    @PostMapping("/auth/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout() {
        // nothing kept on the server
    }

    @Operation(summary = "Thông tin tài khoản đang đăng nhập",
            description = "v1: GET /me")
    @GetMapping("/me")
    public CurrentUserResponse me() {
        return accountService.getCurrentUser(securityUtils.getCurrentAccountId());
    }

    @Operation(summary = "Cập nhật hồ sơ của tôi",
            description = "v1: PUT /me/profile")
    @PutMapping("/me/profile")
    public CurrentUserResponse updateProfile(@Valid @RequestBody UpdateProfileRequest request) {
        return accountService.updateProfile(securityUtils.getCurrentAccountId(), request);
    }

    @Operation(summary = "Đổi mật khẩu",
            description = "204. v1: PUT /me/password")
    @PutMapping("/me/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changePassword(@Valid @RequestBody ChangePasswordRequest request) {
        accountService.changePassword(securityUtils.getCurrentAccountId(), request);
    }
}
