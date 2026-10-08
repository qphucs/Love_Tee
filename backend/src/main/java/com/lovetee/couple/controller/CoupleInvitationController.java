package com.lovetee.couple.controller;

import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.couple.dto.request.CreateCoupleRequest;
import com.lovetee.couple.dto.response.CoupleInvitationsResponse;
import com.lovetee.couple.dto.response.MyCoupleResponse;
import com.lovetee.couple.service.CoupleInvitationService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

/** Couple invitations by phone number (customer). A pending couple is the invitation. */
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class CoupleInvitationController {

    private final CoupleInvitationService invitationService;
    private final SecurityUtils securityUtils;

    private Integer currentCustomerId() {
        return securityUtils.getCurrentCustomerId().intValue();
    }

    /** Sends an invitation; the answer is the same whether the phone has an account (and a couple) or not. */
    @PostMapping("/couples")
    public ApiResponse<MyCoupleResponse> createCouple(@Valid @RequestBody CreateCoupleRequest request) {
        return new ApiResponse<>(true, CoupleInvitationService.SENT_MESSAGE,
                invitationService.invite(currentCustomerId(), request));
    }

    @PostMapping("/couples/{coupleId}/cancel")
    public ApiResponse<Void> cancelInvitation(@PathVariable Integer coupleId) {
        invitationService.cancel(currentCustomerId(), coupleId);
        return new ApiResponse<>(true, "Đã hủy lời mời", null);
    }

    @GetMapping("/me/couple-invitations")
    public ApiResponse<CoupleInvitationsResponse> getMyInvitations() {
        return ApiResponse.success(invitationService.received(currentCustomerId()));
    }

    @PostMapping("/couples/{coupleId}/accept")
    public ApiResponse<MyCoupleResponse> acceptInvitation(@PathVariable Integer coupleId) {
        return new ApiResponse<>(true, "Hai bạn đã chính thức thành cặp đôi",
                invitationService.accept(currentCustomerId(), coupleId));
    }

    @PostMapping("/couples/{coupleId}/decline")
    public ApiResponse<Void> declineInvitation(@PathVariable Integer coupleId) {
        invitationService.decline(currentCustomerId(), coupleId);
        return new ApiResponse<>(true, "Đã từ chối lời mời", null);
    }
}
