package com.lovetee.couple.controller;

import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.couple.dto.request.MilestoneStatusRequest;
import com.lovetee.couple.dto.request.MilestoneUpsertRequest;
import com.lovetee.couple.dto.response.AdminMilestoneResponse;
import com.lovetee.couple.dto.response.MilestoneCoupleResponse;
import com.lovetee.couple.service.AdminMilestoneService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Milestone administration (admin only). */
@RestController
@RequestMapping("/api/v1/admin/milestones")
@RequiredArgsConstructor
public class AdminMilestoneController {

    private final AdminMilestoneService adminMilestoneService;

    /** keyword (code, name), status, rewardType, sort (days | code | name, asc / desc). Paging: page (zero-based), size. */
    @GetMapping
    public ApiResponse<PageResponse<AdminMilestoneResponse>> getMilestones(@RequestParam(required = false) String keyword,
                                                                           @RequestParam(required = false) String status,
                                                                           @RequestParam(required = false) String rewardType,
                                                                           @RequestParam(required = false) String sort,
                                                                           @RequestParam(defaultValue = "0") int page,
                                                                           @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(adminMilestoneService.list(keyword, status, rewardType, sort, page, size));
    }

    @GetMapping("/{milestoneId}")
    public ApiResponse<AdminMilestoneResponse> getMilestone(@PathVariable Integer milestoneId) {
        return ApiResponse.success(adminMilestoneService.get(milestoneId));
    }

    /** Couples that reached the milestone, paged. */
    @GetMapping("/{milestoneId}/couples")
    public ApiResponse<PageResponse<MilestoneCoupleResponse>> getMilestoneCouples(@PathVariable Integer milestoneId,
                                                                                  @RequestParam(defaultValue = "0") int page,
                                                                                  @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(adminMilestoneService.couplesOf(milestoneId, page, size));
    }

    @PostMapping
    public ApiResponse<AdminMilestoneResponse> createMilestone(@Valid @RequestBody MilestoneUpsertRequest request) {
        AdminMilestoneResponse milestone = adminMilestoneService.create(request);
        return new ApiResponse<>(true, "Đã tạo cột mốc " + milestone.milestoneCode(), milestone);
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
