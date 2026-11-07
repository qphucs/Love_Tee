package com.lovetee.couple.controller;

import com.lovetee.common.response.ApiResponse;
import com.lovetee.couple.dto.response.CoupleRewardResponse;
import com.lovetee.couple.dto.response.GiftToFulfilResponse;
import com.lovetee.couple.service.AdminMilestoneService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/** Milestone gifts handed over by the shop (admin only). */
@Tag(name = ApiDocGroups.ADMIN_LOVE, description = ApiDocGroups.ADMIN_LOVE_DESC)
@RestController
@RequestMapping("/api/v1/admin/couple-milestone-rewards")
@RequiredArgsConstructor
public class AdminCoupleRewardController {

    private final AdminMilestoneService adminMilestoneService;

    /** "Quà cần trao": claimed gifts not handed over yet, oldest claim first. */
    @Operation(summary = "Quà cần trao",
            description = "Quà hiện vật khách đã nhận nhưng chưa trao, cũ nhất trước.")
    @GetMapping("/gifts")
    public ApiResponse<List<GiftToFulfilResponse>> getGiftsToFulfil() {
        return ApiResponse.success(adminMilestoneService.giftsToFulfil());
    }

    @Operation(summary = "Đánh dấu đã trao quà")
    @PutMapping("/{rewardId}/fulfill")
    public ApiResponse<CoupleRewardResponse> fulfillGift(@PathVariable Integer rewardId) {
        return new ApiResponse<>(true, "Đã đánh dấu đã trao quà", adminMilestoneService.fulfill(rewardId));
    }
}
