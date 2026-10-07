package com.lovetee.couple.controller;

import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.couple.dto.request.CreateCoupleRequest;
import com.lovetee.couple.dto.request.UpdateCoupleRequest;
import com.lovetee.couple.dto.response.CheckMilestonesResponse;
import com.lovetee.couple.dto.response.ClaimRewardResponse;
import com.lovetee.couple.dto.response.MilestoneResponse;
import com.lovetee.couple.dto.response.MyCoupleResponse;
import com.lovetee.couple.service.CoupleService;
import com.lovetee.couple.service.MilestoneService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Couple profile, love-day milestones and their rewards (customer; GET /milestones is public). */
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class CoupleController {

    private final CoupleService coupleService;
    private final MilestoneService milestoneService;
    private final SecurityUtils securityUtils;

    /** couples.*_customer_id are INT, the couple module works with Integer ids. */
    private Integer currentCustomerId() {
        return securityUtils.getCurrentCustomerId().intValue();
    }

    /** Creates a pending couple and invites the partner; same answer whether the phone has an account or not. */
    @PostMapping("/couples")
    public ApiResponse<MyCoupleResponse> createCouple(@Valid @RequestBody CreateCoupleRequest request) {
        return new ApiResponse<>(true, "Đã gửi lời mời nếu số điện thoại hợp lệ",
                coupleService.create(currentCustomerId(), request));
    }

    /** The couple of the signed-in customer, data null when there is none. Reached milestones are granted first. */
    @GetMapping("/me/couples")
    public ApiResponse<MyCoupleResponse> getMyCouple() {
        return ApiResponse.success(coupleService.getMyCouple(currentCustomerId()));
    }

    @PutMapping("/couples/{coupleId}")
    public ApiResponse<MyCoupleResponse> updateCouple(@PathVariable Integer coupleId,
                                                      @Valid @RequestBody UpdateCoupleRequest request) {
        return new ApiResponse<>(true, "Đã cập nhật tên cặp đôi",
                coupleService.rename(currentCustomerId(), coupleId, request));
    }

    @PutMapping("/couples/{coupleId}/leave")
    public ApiResponse<Void> leaveCouple(@PathVariable Integer coupleId) {
        coupleService.leave(currentCustomerId(), coupleId);
        return new ApiResponse<>(true, "Bạn đã rời cặp đôi", null);
    }

    @GetMapping("/milestones")
    public ApiResponse<List<MilestoneResponse>> getMilestones() {
        return ApiResponse.success(milestoneService.listPublic());
    }

    @PostMapping("/couples/{coupleId}/check-milestones")
    public ApiResponse<CheckMilestonesResponse> checkMilestones(@PathVariable Integer coupleId) {
        return ApiResponse.success(milestoneService.checkForCustomer(currentCustomerId(), coupleId));
    }

    @PostMapping("/couple-milestone-rewards/{rewardId}/claim")
    public ApiResponse<ClaimRewardResponse> claimReward(@PathVariable Integer rewardId) {
        ClaimRewardResponse result = milestoneService.claim(currentCustomerId(), rewardId);
        return new ApiResponse<>(true, result.message(), result);
    }
}
