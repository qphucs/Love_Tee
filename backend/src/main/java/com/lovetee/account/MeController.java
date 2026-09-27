package com.lovetee.account;
import org.springframework.web.bind.annotation.*;
import com.lovetee.common.response.ApiResponse;
@RestController @RequestMapping("/api/v1/me")
public class MeController {
    @GetMapping public ApiResponse<Object> getProfile() { return ApiResponse.success(null); }
    @PutMapping("/profile") public ApiResponse<Object> updateProfile() { return ApiResponse.success(null); }
    @PutMapping("/password") public ApiResponse<Object> updatePassword() { return ApiResponse.success(null); }
}
