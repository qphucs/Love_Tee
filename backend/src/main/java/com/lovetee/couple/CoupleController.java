package com.lovetee.couple;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.couple.dto.CoupleResponse;
import com.lovetee.couple.entity.Couple;
import com.lovetee.couple.repository.CoupleRepository;
import com.lovetee.voucher.service.VoucherService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class CoupleController {

    private final VoucherService voucherService;
    private final CoupleRepository coupleRepository;
    private final SecurityUtils securityUtils;

    @PostMapping("/couples") public ApiResponse<Object> createCouple() { return ApiResponse.success(null); }
    /** Couples of the signed-in customer (owner or partner), any status. */
    @GetMapping("/me/couples")
    public ApiResponse<List<CoupleResponse>> getMyCouples() {
        Integer customerId = securityUtils.getCurrentCustomerId().intValue();
        return ApiResponse.success(coupleRepository.findAllOfCustomer(customerId).stream().map(CoupleResponse::from).toList());
    }
    @PutMapping("/couples/{coupleId}") public ApiResponse<Object> updateCouple(@PathVariable String coupleId) { return ApiResponse.success(null); }
    @GetMapping("/milestones") public ApiResponse<Object> getMilestones() { return ApiResponse.success(null); }
    @PostMapping("/couples/{coupleId}/check-milestones") public ApiResponse<Object> checkMilestone(@PathVariable String coupleId) { return ApiResponse.success(null); }

    @PostMapping("/couple-milestone-rewards/{rewardId}/claim")
    public ApiResponse<Object> claimReward(@PathVariable Integer rewardId) {
        Integer customerId = securityUtils.getCurrentCustomerId().intValue();
        Couple couple = coupleRepository.findActiveCoupleOfCustomer(customerId)
                .orElseThrow(() -> new BadRequestException("Bạn chưa có hồ sơ cặp đôi đang hoạt động"));
        voucherService.claimMilestoneReward(rewardId, customerId, couple.getCoupleId());
        return ApiResponse.success("Claimed successfully");
    }
}
