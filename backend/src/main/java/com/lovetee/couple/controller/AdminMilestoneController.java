package com.lovetee.couple.controller;

import com.lovetee.common.response.ApiResponse;
import com.lovetee.couple.dto.request.MilestoneStatusRequest;
import com.lovetee.couple.dto.request.MilestoneUpsertRequest;
import com.lovetee.couple.dto.response.AdminMilestoneResponse;
import com.lovetee.couple.dto.response.MilestoneCoupleResponse;
import com.lovetee.couple.service.AdminMilestoneService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Milestone administration. Reads: admin area; writes: manager and admin (SecurityConfig). */
@RestController
@RequestMapping("/api/v1/admin/milestones")
@RequiredArgsConstructor
public class AdminMilestoneController {

    private final AdminMilestoneService adminMilestoneService;

    @GetMapping
    public ApiResponse<List<AdminMilestoneResponse>> getMilestones() {
        return ApiResponse.success(adminMilestoneService.list());
    }

    /** Couples that reached the milestone (eye icon of the milestone table). */
    @GetMapping("/{milestoneId}/couples")
    public ApiResponse<List<MilestoneCoupleResponse>> getMilestoneCouples(@PathVariable Integer milestoneId) {
        return ApiResponse.success(adminMilestoneService.couplesOf(milestoneId));
    }

    @PostMapping
    public ApiResponse<AdminMilestoneResponse> createMilestone(@Valid @RequestBody MilestoneUpsertRequest request) {
        return new ApiResponse<>(true, "Đã tạo cột mốc", adminMilestoneService.create(request));
    }

    @PutMapping("/{milestoneId}")
    public ApiResponse<AdminMilestoneResponse> updateMilestone(@PathVariable Integer milestoneId,
                                                               @Valid @RequestBody MilestoneUpsertRequest request) {
        return new ApiResponse<>(true, "Đã cập nhật cột mốc", adminMilestoneService.update(milestoneId, request));
    }

    @PutMapping("/{milestoneId}/status")
    public ApiResponse<AdminMilestoneResponse> updateMilestoneStatus(@PathVariable Integer milestoneId,
                                                                     @Valid @RequestBody MilestoneStatusRequest request) {
        AdminMilestoneResponse milestone = adminMilestoneService.setStatus(milestoneId, request.getIsActive());
        return new ApiResponse<>(true, request.getIsActive() ? "Đã bật cột mốc" : "Đã tắt cột mốc", milestone);
    }
}
