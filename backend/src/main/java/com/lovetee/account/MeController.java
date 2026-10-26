package com.lovetee.account;

import com.lovetee.account.dto.ChangePasswordRequest;
import com.lovetee.account.dto.CurrentUserResponse;
import com.lovetee.account.dto.UpdateProfileRequest;
import com.lovetee.account.service.AccountService;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.myaccount.dto.ProfileDtos.MyProfileView;
import com.lovetee.myaccount.service.MyProfileService;
import com.lovetee.common.util.SecurityUtils;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@Tag(name = ApiDocGroups.AUTH, description = ApiDocGroups.AUTH_DESC)
@RestController
@RequestMapping("/api/v1/me")
@RequiredArgsConstructor
public class MeController {

    private final AccountService accountService;
    private final MyProfileService myProfileService;
    private final SecurityUtils securityUtils;

    @Operation(summary = "Thông tin tài khoản đang đăng nhập",
            description = "Vai trò, trạng thái và hồ sơ (khách hàng hoặc nhân viên).")
    @GetMapping
    public ApiResponse<CurrentUserResponse> getProfile() {
        return ApiResponse.success(accountService.getCurrentUser(securityUtils.getCurrentAccountId()));
    }

    @Operation(summary = "Hồ sơ của tôi (khách hàng)",
            description = "Email và SĐT chỉ trả dạng che bớt; kèm ảnh đại diện, ID LoveTee và số lần còn đổi ID hôm nay. Tài khoản nhân viên → 403.")
    @GetMapping("/profile")
    public ApiResponse<MyProfileView> myProfile() {
        return ApiResponse.success(myProfileService.profile(securityUtils.getCurrentCustomerId()));
    }

    @Operation(summary = "Cập nhật hồ sơ của tôi",
            description = "Họ tên 2–100 ký tự, giới tính male | female | other, ngày sinh không ở tương lai và tuổi 13–100. "
                    + "SĐT trong body chỉ áp dụng cho hồ sơ nhân viên; SĐT / email của khách đổi qua /me/phone, /me/email (cần mật khẩu).")
    @PutMapping("/profile")
    public ApiResponse<CurrentUserResponse> updateProfile(@Valid @RequestBody UpdateProfileRequest request) {
        CurrentUserResponse user = accountService.updateProfile(securityUtils.getCurrentAccountId(), request);
        return new ApiResponse<>(true, "Cập nhật hồ sơ thành công", user);
    }

    @Operation(summary = "Đổi mật khẩu",
            description = "Cần mật khẩu hiện tại (oldPassword). Mật khẩu mới ≥ 8 ký tự, có chữ và số, khác mật khẩu cũ. "
                    + "Đổi xong mọi token cũ hết hiệu lực: đăng nhập lại.")
    @PutMapping("/password")
    public ApiResponse<String> changePassword(@Valid @RequestBody ChangePasswordRequest request) {
        accountService.changePassword(securityUtils.getCurrentAccountId(), request);
        return new ApiResponse<>(true, "Đổi mật khẩu thành công", null);
    }
}
