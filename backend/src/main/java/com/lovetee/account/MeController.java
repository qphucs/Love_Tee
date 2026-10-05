package com.lovetee.account;

import com.lovetee.account.dto.ChangePasswordRequest;
import com.lovetee.account.dto.CurrentUserResponse;
import com.lovetee.account.dto.UpdateProfileRequest;
import com.lovetee.account.service.AccountService;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.util.SecurityUtils;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/me")
@RequiredArgsConstructor
public class MeController {

    private final AccountService accountService;
    private final SecurityUtils securityUtils;

    @GetMapping
    public ApiResponse<CurrentUserResponse> getProfile() {
        return ApiResponse.success(accountService.getCurrentUser(securityUtils.getCurrentAccountId()));
    }

    @PutMapping("/profile")
    public ApiResponse<CurrentUserResponse> updateProfile(@Valid @RequestBody UpdateProfileRequest request) {
        CurrentUserResponse user = accountService.updateProfile(securityUtils.getCurrentAccountId(), request);
        return new ApiResponse<>(true, "Cập nhật hồ sơ thành công", user);
    }

    @PutMapping("/password")
    public ApiResponse<String> changePassword(@Valid @RequestBody ChangePasswordRequest request) {
        accountService.changePassword(securityUtils.getCurrentAccountId(), request);
        return new ApiResponse<>(true, "Đổi mật khẩu thành công", null);
    }
}
