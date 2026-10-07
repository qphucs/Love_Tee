package com.lovetee.couple.controller;

import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.couple.dto.request.CoupleInvitationRequest;
import com.lovetee.couple.dto.response.MyCoupleResponse;
import com.lovetee.couple.dto.response.ReceivedInvitationResponse;
import com.lovetee.couple.service.CoupleInvitationService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Partner invitations of pending couples (customer). */
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class CoupleInvitationController {

    private final CoupleInvitationService invitationService;
    private final SecurityUtils securityUtils;

    private Integer currentCustomerId() {
        return securityUtils.getCurrentCustomerId().intValue();
    }

    /** Owner of a pending couple invites (another) phone number. */
    @PostMapping("/couples/{coupleId}/invitations")
    public ApiResponse<MyCoupleResponse> sendInvitation(@PathVariable Integer coupleId,
                                                        @Valid @RequestBody CoupleInvitationRequest request) {
        return new ApiResponse<>(true, "Đã gửi lời mời nếu số điện thoại hợp lệ",
                invitationService.resend(currentCustomerId(), coupleId, request.getPartnerPhone()));
    }

    /** Owner cancels the invitation: the pending couple is archived. */
    @DeleteMapping("/couples/{coupleId}/invitations")
    public ApiResponse<Void> cancelInvitation(@PathVariable Integer coupleId) {
        invitationService.cancel(currentCustomerId(), coupleId);
        return new ApiResponse<>(true, "Đã hủy lời mời", null);
    }

    @GetMapping("/me/couple-invitations")
    public ApiResponse<List<ReceivedInvitationResponse>> getMyInvitations() {
        return ApiResponse.success(invitationService.received(currentCustomerId()));
    }

    @PostMapping("/couple-invitations/{coupleId}/accept")
    public ApiResponse<MyCoupleResponse> acceptInvitation(@PathVariable Integer coupleId) {
        return new ApiResponse<>(true, "Hai bạn đã chính thức thành cặp đôi",
                invitationService.accept(currentCustomerId(), coupleId));
    }

    @PostMapping("/couple-invitations/{coupleId}/decline")
    public ApiResponse<Void> declineInvitation(@PathVariable Integer coupleId) {
        invitationService.decline(currentCustomerId(), coupleId);
        return new ApiResponse<>(true, "Đã từ chối lời mời", null);
    }
}
