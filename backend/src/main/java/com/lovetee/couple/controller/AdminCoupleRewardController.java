package com.lovetee.couple.controller;

import com.lovetee.common.response.ApiResponse;
import com.lovetee.couple.dto.response.CoupleRewardResponse;
import com.lovetee.couple.dto.response.GiftToFulfilResponse;
import com.lovetee.couple.service.AdminMilestoneService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Milestone gifts handed over by the shop. Reads: admin area; fulfil: manager and admin (SecurityConfig). */
@RestController
@RequestMapping("/api/v1/admin/couple-milestone-rewards")
@RequiredArgsConstructor
public class AdminCoupleRewardController {

    private final AdminMilestoneService adminMilestoneService;

    /** "Quà cần trao": claimed gifts not handed over yet, oldest claim first. */
    @GetMapping("/gifts")
    public ApiResponse<List<GiftToFulfilResponse>> getGiftsToFulfil() {
        return ApiResponse.success(adminMilestoneService.giftsToFulfil());
    }

    @PutMapping("/{rewardId}/fulfill")
    public ApiResponse<CoupleRewardResponse> fulfillGift(@PathVariable Integer rewardId) {
        return new ApiResponse<>(true, "Đã đánh dấu đã trao quà", adminMilestoneService.fulfill(rewardId));
    }
}
