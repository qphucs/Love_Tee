package com.lovetee.couple.controller;

import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.couple.dto.request.UpdateCoupleRequest;
import com.lovetee.couple.dto.response.CheckMilestonesResponse;
import com.lovetee.couple.dto.response.ClaimRewardResponse;
import com.lovetee.couple.dto.response.CoupleSummaryResponse;
import com.lovetee.couple.dto.response.MilestoneResponse;
import com.lovetee.couple.dto.response.MyCoupleResponse;
import com.lovetee.couple.service.CoupleService;
import com.lovetee.couple.service.CoupleRankingService;
import com.lovetee.couple.service.CoupleSummaryService;
import com.lovetee.couple.dto.response.CoupleRankingItemResponse;
import com.lovetee.couple.service.MilestoneService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/** The couple of the signed-in customer, its love-day milestones and their rewards (GET /milestones is public). */
@Tag(name = ApiDocGroups.COUPLE, description = ApiDocGroups.COUPLE_DESC)
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class CoupleController {

    private final CoupleService coupleService;
    private final CoupleSummaryService coupleSummaryService;
    private final CoupleRankingService coupleRankingService;
    private final MilestoneService milestoneService;
    private final SecurityUtils securityUtils;

    /** couples.*_customer_id are INT, the couple module works with Integer ids. */
    private Integer currentCustomerId() {
        return securityUtils.getCurrentCustomerId().intValue();
    }

    /** The active couple (reached milestones granted first) or the invitation the customer sent; data null if none. */
    @Operation(summary = "Cặp đôi của tôi",
            description = "Cặp đôi đang hoạt động (kèm số ngày yêu, cột mốc đã đạt) hoặc lời mời mình đã gửi; data = null nếu chưa có.")
    @GetMapping("/me/couple")
    public ApiResponse<MyCoupleResponse> getMyCouple() {
        return ApiResponse.success(coupleService.getMyCouple(currentCustomerId()));
    }

    @Operation(summary = "Tổng hợp Hồ sơ couple",
            description = "state: single (chưa có gì) | invited (đã gửi lời mời đang chờ) | received (có lời mời gửi đến) | active; "
                    + "kèm ID LoveTee của tôi, số lần đổi ID còn lại hôm nay, cặp đôi (như GET /me/couple) và lời mời nhận được.")
    @GetMapping("/me/couple/summary")
    public ApiResponse<CoupleSummaryResponse> summary() {
        return ApiResponse.success(coupleSummaryService.summary(currentCustomerId()));
    }

    @Operation(summary = "Đặt tên cặp đôi")
    @PutMapping("/couples/{coupleId}/name")
    public ApiResponse<MyCoupleResponse> renameCouple(@PathVariable Integer coupleId,
                                                      @Valid @RequestBody UpdateCoupleRequest request) {
        return new ApiResponse<>(true, "Đã cập nhật tên cặp đôi",
                coupleService.rename(currentCustomerId(), coupleId, request));
    }

    @Operation(summary = "Rời cặp đôi",
            description = "Cặp đôi chuyển sang lưu trữ (không xoá dữ liệu).")
    @PostMapping("/couples/{coupleId}/leave")
    public ApiResponse<Void> leaveCouple(@PathVariable Integer coupleId) {
        coupleService.leave(currentCustomerId(), coupleId);
        return new ApiResponse<>(true, "Bạn đã rời cặp đôi", null);
    }

    @Operation(summary = "Bảng xếp hạng cặp đôi",
            description = "Công khai: các cặp đang yêu lâu nhất (tên cặp và số ngày yêu, không có thông tin cá nhân).")
    @GetMapping("/couples/ranking")
    public ApiResponse<List<CoupleRankingItemResponse>> ranking(@RequestParam(defaultValue = "5") int limit) {
        return ApiResponse.success(coupleRankingService.top(limit));
    }

    @Operation(summary = "Các cột mốc Love Day đang bật",
            description = "Công khai: dùng cho trang giới thiệu Love Day.")
    @GetMapping("/milestones")
    public ApiResponse<List<MilestoneResponse>> getMilestones() {
        return ApiResponse.success(milestoneService.listPublic());
    }

    @Operation(summary = "Kiểm tra cột mốc vừa đạt",
            description = "Ghi nhận các cột mốc cặp đôi đã đủ ngày.")
    @PostMapping("/couples/{coupleId}/check-milestones")
    public ApiResponse<CheckMilestonesResponse> checkMilestones(@PathVariable Integer coupleId) {
        return ApiResponse.success(milestoneService.checkForCustomer(currentCustomerId(), coupleId));
    }

    @Operation(summary = "Nhận quà cột mốc",
            description = "Mỗi phần thưởng nhận một lần (bấm hai lần → 409). Voucher dùng chung cho cả hai (hạn 30 ngày từ lúc nhận), điểm cộng cho cặp đôi, quà hiện vật chờ cửa hàng trao.")
    @PostMapping("/couple-milestone-rewards/{rewardId}/claim")
    public ApiResponse<ClaimRewardResponse> claimReward(@PathVariable Integer rewardId) {
        ClaimRewardResponse result = milestoneService.claim(currentCustomerId(), rewardId);
        return new ApiResponse<>(true, result.message(), result);
    }
}
