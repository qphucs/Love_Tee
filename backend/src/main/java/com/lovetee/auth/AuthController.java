package com.lovetee.auth;

import com.lovetee.auth.dto.AuthResponse;
import com.lovetee.auth.dto.GoogleLoginRequest;
import com.lovetee.auth.dto.LoginRequest;
import com.lovetee.auth.dto.RefreshTokenRequest;
import com.lovetee.auth.dto.RegisterRequest;
import com.lovetee.auth.service.AuthService;
import com.lovetee.auth.service.LoginAttemptLimiter;
import com.lovetee.common.response.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@Tag(name = ApiDocGroups.AUTH, description = ApiDocGroups.AUTH_DESC)
@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;
    private final LoginAttemptLimiter loginLimiter;

    @Operation(summary = "Đăng ký tài khoản khách hàng",
            description = "Tạo tài khoản customer + hồ sơ khách (mã CUS tự sinh) rồi trả token luôn: đăng ký xong là đăng nhập. Email và SĐT không được trùng.")
    @PostMapping("/register")
    public ApiResponse<AuthResponse> register(@Valid @RequestBody RegisterRequest request) {
        return new ApiResponse<>(true, "Đăng ký thành công", authService.register(request));
    }

    @Operation(summary = "Đăng nhập",
            description = "Trả accessToken, refreshToken và thông tin tài khoản. Tài khoản bị khoá hoặc nhân viên đã nghỉ việc không đăng nhập được. Sai quá 5 lần trong 15 phút (theo email) hoặc 20 lần (theo IP) thì trả 429.")
    @PostMapping("/login")
    public ApiResponse<AuthResponse> login(@Valid @RequestBody LoginRequest request, HttpServletRequest http) {
        AuthResponse auth = loginLimiter.attempt(request.getEmail(), http, () -> authService.login(request));
        return new ApiResponse<>(true, "Đăng nhập thành công", auth);
    }

    @Operation(summary = "Đăng nhập bằng Google",
            description = "Xác thực Google ID Token và trả về thông tin đăng nhập.")
    @CrossOrigin(origins = "*")
    @PostMapping("/google")
    public ApiResponse<AuthResponse> authenticateGoogle(@Valid @RequestBody GoogleLoginRequest request) {
        return new ApiResponse<>(true, "Đăng nhập Google thành công", authService.loginWithGoogle(request));
    }

    @Operation(summary = "Làm mới access token",
            description = "Gửi refreshToken còn hạn để lấy cặp token mới.")
    @PostMapping("/refresh-token")
    public ApiResponse<AuthResponse> refreshToken(@Valid @RequestBody RefreshTokenRequest request) {
        return ApiResponse.success(authService.refreshToken(request));
    }

    /** Tokens are stateless; the client signs out by discarding them. */
    @Operation(summary = "Đăng xuất",
            description = "Token không lưu ở server: client tự xoá token là xong.")
    @PostMapping("/logout")
    public ApiResponse<String> logout() {
        return new ApiResponse<>(true, "Đăng xuất thành công", null);
    }
}
