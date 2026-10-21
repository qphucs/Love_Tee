package com.lovetee.couple.controller;

import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.couple.dto.request.CreateCoupleRequest;
import com.lovetee.couple.dto.response.CoupleInvitationsResponse;
import com.lovetee.couple.dto.response.CoupleLookupResponse;
import com.lovetee.couple.dto.response.MyCoupleResponse;
import com.lovetee.couple.service.CoupleInvitationService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/** Couple invitations by phone number (customer). A pending couple is the invitation. */
@Tag(name = ApiDocGroups.COUPLE, description = ApiDocGroups.COUPLE_DESC)
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class CoupleInvitationController {

    private final CoupleInvitationService invitationService;
    private final SecurityUtils securityUtils;

    private Integer currentCustomerId() {
        return securityUtils.getCurrentCustomerId().intValue();
    }

    @Operation(summary = "Tra cứu ID LoveTee trước khi mời",
            description = "loveId dạng LT-XXXXXX (nhập thường, có dấu cách vẫn được). Trả về tên che bớt (Ngô T*** L***) và ảnh đại diện; "
                    + "không cho biết người đó đã có cặp đôi hay chưa. Không tìm thấy → 404; ID của chính mình → 400; "
                    + "tối đa 20 lần tra cứu + mời mỗi giờ cho mỗi tài khoản (vượt → 429).")
    @GetMapping("/couples/lookup")
    public ApiResponse<CoupleLookupResponse> lookup(@RequestParam String loveId) {
        return ApiResponse.success(invitationService.lookup(currentCustomerId(), loveId));
    }

    /** Sends an invitation by ID LoveTee. */
    @Operation(summary = "Gửi lời mời ghép đôi",
            description = "Mời bằng ID LoveTee { coupleName, loveId } (SĐT chỉ còn ở lời mời cũ). Không tìm thấy ID → 404; ID của mình → 400; "
                    + "đang có cặp đôi hoặc đang có lời mời chờ → 409; tính chung giới hạn 20 lần mỗi giờ với tra cứu (429).")
    @PostMapping("/couples")
    public ApiResponse<MyCoupleResponse> createCouple(@Valid @RequestBody CreateCoupleRequest request) {
        return new ApiResponse<>(true, CoupleInvitationService.SENT_MESSAGE,
                invitationService.invite(currentCustomerId(), request));
    }

    @Operation(summary = "Huỷ lời mời mình đã gửi")
    @PostMapping("/couples/{coupleId}/cancel")
    public ApiResponse<Void> cancelInvitation(@PathVariable Integer coupleId) {
        invitationService.cancel(currentCustomerId(), coupleId);
        return new ApiResponse<>(true, "Đã hủy lời mời", null);
    }

    @Operation(summary = "Lời mời ghép đôi gửi đến tôi")
    @GetMapping("/me/couple-invitations")
    public ApiResponse<CoupleInvitationsResponse> getMyInvitations() {
        return ApiResponse.success(invitationService.received(currentCustomerId()));
    }

    @Operation(summary = "Chấp nhận lời mời")
    @PostMapping("/couples/{coupleId}/accept")
    public ApiResponse<MyCoupleResponse> acceptInvitation(@PathVariable Integer coupleId) {
        return new ApiResponse<>(true, "Hai bạn đã chính thức thành cặp đôi",
                invitationService.accept(currentCustomerId(), coupleId));
    }

    @Operation(summary = "Từ chối lời mời")
    @PostMapping("/couples/{coupleId}/decline")
    public ApiResponse<Void> declineInvitation(@PathVariable Integer coupleId) {
        invitationService.decline(currentCustomerId(), coupleId);
        return new ApiResponse<>(true, "Đã từ chối lời mời", null);
    }
}
