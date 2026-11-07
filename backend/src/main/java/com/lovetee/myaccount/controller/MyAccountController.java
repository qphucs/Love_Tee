package com.lovetee.myaccount.controller;

import com.lovetee.common.apidoc.ApiDocGroups;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.myaccount.dto.AddressDtos.AddressRequest;
import com.lovetee.myaccount.dto.AddressDtos.AddressView;
import com.lovetee.myaccount.dto.AddressDtos.StatusRequest;
import com.lovetee.myaccount.dto.ProfileDtos.*;
import com.lovetee.myaccount.service.LoveIdService;
import com.lovetee.myaccount.service.MyAddressService;
import com.lovetee.myaccount.service.MyProfileService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;

/**
 * "Tài khoản của tôi" of the signed-in customer (or admin, through their customer profile). The customer always comes
 * from the token, never from the request; another customer's data answers 404.
 */
@Tag(name = ApiDocGroups.MY_ACCOUNT, description = ApiDocGroups.MY_ACCOUNT_DESC)
@RestController
@RequestMapping("/api/v1/me")
@RequiredArgsConstructor
public class MyAccountController {

    private final MyProfileService profileService;
    private final MyAddressService addressService;
    private final LoveIdService loveIdService;
    private final SecurityUtils securityUtils;

    // ---------------------------------------------------------------- profile

    @Operation(summary = "Ảnh đại diện mới",
            description = "multipart file: JPG / PNG / WEBP (kiểm tra nội dung thật), tối đa 2MB, tối thiểu 200x200 px. Ảnh mới thay ảnh cũ.")
    @PostMapping(value = "/avatar", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<MyProfileView> changeAvatar(@RequestParam("file") MultipartFile file) throws IOException {
        return new ApiResponse<>(true, "Đã cập nhật ảnh đại diện", profileService.changeAvatar(customerId(), file));
    }

    @Operation(summary = "Gỡ ảnh đại diện", description = "Trở về ảnh chữ cái đầu của tên.")
    @DeleteMapping("/avatar")
    public ApiResponse<MyProfileView> removeAvatar() {
        return new ApiResponse<>(true, "Đã gỡ ảnh đại diện", profileService.removeAvatar(customerId()));
    }

    @Operation(summary = "Đổi email",
            description = "Bắt buộc mật khẩu hiện tại. Email mới cũng là email đăng nhập; không trùng tài khoản / khách khác (409).")
    @PutMapping("/email")
    public ApiResponse<MyProfileView> changeEmail(@Valid @RequestBody ChangeEmailRequest request) {
        return new ApiResponse<>(true, "Đã đổi email", profileService.changeEmail(securityUtils.getCurrentAccountId(),
                customerId(), request.getEmail(), request.getCurrentPassword()));
    }

    @Operation(summary = "Đổi số điện thoại",
            description = "Bắt buộc mật khẩu hiện tại. Số di động Việt Nam 10 chữ số (03, 05, 07, 08, 09); không trùng khách khác (409).")
    @PutMapping("/phone")
    public ApiResponse<MyProfileView> changePhone(@Valid @RequestBody ChangePhoneRequest request) {
        return new ApiResponse<>(true, "Đã đổi số điện thoại", profileService.changePhone(securityUtils.getCurrentAccountId(),
                customerId(), request.getPhone(), request.getCurrentPassword()));
    }

    @Operation(summary = "Đổi ID LoveTee",
            description = "Bắt buộc mật khẩu hiện tại; tối đa 3 lần mỗi ngày (vượt → 429). ID cũ hết hiệu lực ngay; lời mời đã gửi vẫn giữ.")
    @PostMapping("/love-id/regenerate")
    public ApiResponse<LoveIdView> regenerateLoveId(@Valid @RequestBody PasswordConfirmRequest request) {
        Long customerId = customerId();
        String loveId = loveIdService.regenerate(securityUtils.getCurrentAccountId(), customerId, request.getCurrentPassword());
        return new ApiResponse<>(true, "Đã đổi ID LoveTee", new LoveIdView(loveId, loveIdService.changesLeftToday(customerId)));
    }

    // ---------------------------------------------------------------- address book

    @Operation(summary = "Sổ địa chỉ của tôi",
            description = "Địa chỉ đang dùng, mặc định trước. needsUpdate = địa chỉ cũ thiếu tỉnh / phường theo đơn vị hành chính mới.")
    @GetMapping("/addresses")
    public ApiResponse<List<AddressView>> addresses() {
        return ApiResponse.success(addressService.list(customerId()));
    }

    @Operation(summary = "Thêm địa chỉ",
            description = "Tối đa 20 địa chỉ; địa chỉ đầu tiên tự là mặc định; không trùng địa chỉ đã có (409). Mã tỉnh / phường lấy từ /address/provinces.")
    @PostMapping("/addresses")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<AddressView> createAddress(@Valid @RequestBody AddressRequest request) {
        return new ApiResponse<>(true, "Đã thêm địa chỉ", addressService.create(customerId(), request));
    }

    @Operation(summary = "Sửa địa chỉ", description = "Địa chỉ của khách khác → 404. Đơn cũ giữ địa chỉ đã lưu lúc đặt.")
    @PutMapping("/addresses/{addressId}")
    public ApiResponse<AddressView> updateAddress(@PathVariable Integer addressId, @Valid @RequestBody AddressRequest request) {
        return new ApiResponse<>(true, "Đã lưu địa chỉ", addressService.update(customerId(), addressId, request));
    }

    @Operation(summary = "Đặt làm địa chỉ mặc định", description = "Bỏ mặc định của địa chỉ cũ trong cùng giao dịch.")
    @PutMapping("/addresses/{addressId}/default")
    public ApiResponse<AddressView> setDefaultAddress(@PathVariable Integer addressId) {
        return new ApiResponse<>(true, "Đã đặt làm địa chỉ mặc định", addressService.setDefault(customerId(), addressId));
    }

    @Operation(summary = "Xoá địa chỉ (xoá mềm)",
            description = "{ isActive: false }. Xoá địa chỉ mặc định thì địa chỉ cập nhật gần nhất thành mặc định. Trả sổ địa chỉ mới.")
    @PutMapping("/addresses/{addressId}/status")
    public ApiResponse<List<AddressView>> deactivateAddress(@PathVariable Integer addressId, @Valid @RequestBody StatusRequest request) {
        return new ApiResponse<>(true, "Đã xoá địa chỉ", addressService.deactivate(customerId(), addressId, request.getIsActive()));
    }

    private Long customerId() {
        return securityUtils.getCurrentCustomerId();
    }
}
