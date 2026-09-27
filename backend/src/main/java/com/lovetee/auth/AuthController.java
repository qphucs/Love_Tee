package com.lovetee.auth;
import org.springframework.web.bind.annotation.*;
import com.lovetee.common.response.ApiResponse;
@RestController @RequestMapping("/api/v1/auth")
public class AuthController {
    @PostMapping("/register") public ApiResponse<Object> register() { return ApiResponse.success(null); }
    @PostMapping("/login") public ApiResponse<Object> login() { return ApiResponse.success(null); }
    @PostMapping("/refresh-token") public ApiResponse<Object> refreshToken() { return ApiResponse.success(null); }
    @PostMapping("/logout") public ApiResponse<Object> logout() { return ApiResponse.success(null); }
}
