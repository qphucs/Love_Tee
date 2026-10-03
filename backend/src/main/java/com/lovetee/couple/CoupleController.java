package com.lovetee.couple;

import com.lovetee.common.response.ApiResponse;
import com.lovetee.voucher.service.VoucherService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
public class CoupleController {

    @Autowired
    private VoucherService voucherService;

    // Hardcoded customer ID and couple ID for now
    private Integer getCurrentCustomerId() { return 1; }
    private Integer getCurrentCoupleId() { return 1; }

    @PostMapping("/couples") public ApiResponse<Object> createCouple() { return ApiResponse.success(null); }
    @GetMapping("/me/couples") public ApiResponse<Object> getMyCouples() { return ApiResponse.success(null); }
    @PutMapping("/couples/{coupleId}") public ApiResponse<Object> updateCouple(@PathVariable String coupleId) { return ApiResponse.success(null); }
    @GetMapping("/milestones") public ApiResponse<Object> getMilestones() { return ApiResponse.success(null); }
    @PostMapping("/couples/{coupleId}/check-milestones") public ApiResponse<Object> checkMilestone(@PathVariable String coupleId) { return ApiResponse.success(null); }
    
    @PostMapping("/couple-milestone-rewards/{rewardId}/claim")
    public ApiResponse<Object> claimReward(@PathVariable Integer rewardId) {
        voucherService.claimMilestoneReward(rewardId, getCurrentCustomerId(), getCurrentCoupleId());
        return ApiResponse.success("Claimed successfully");
    }
}
