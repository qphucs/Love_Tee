package com.lovetee.couple;
import org.springframework.web.bind.annotation.*;
import com.lovetee.common.response.ApiResponse;
@RestController @RequestMapping("/api/v1")
public class CoupleController {
    @PostMapping("/couples") public ApiResponse<Object> createCouple() { return ApiResponse.success(null); }
    @GetMapping("/me/couples") public ApiResponse<Object> getMyCouples() { return ApiResponse.success(null); }
    @PutMapping("/couples/{coupleId}") public ApiResponse<Object> updateCouple(@PathVariable String coupleId) { return ApiResponse.success(null); }
    @GetMapping("/milestones") public ApiResponse<Object> getMilestones() { return ApiResponse.success(null); }
    @PostMapping("/couples/{coupleId}/check-milestones") public ApiResponse<Object> checkMilestone(@PathVariable String coupleId) { return ApiResponse.success(null); }
    @PostMapping("/couple-milestone-rewards/{rewardId}/claim") public ApiResponse<Object> claimReward(@PathVariable String rewardId) { return ApiResponse.success(null); }
}
