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

import java.time.LocalDate;
import java.time.LocalDate;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;
import com.lovetee.common.apidoc.ApiDocGroups;
import org.springframework.format.annotation.DateTimeFormat;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/** Milestone administration (admin only). */
@Tag(name = ApiDocGroups.ADMIN_LOVE, description = ApiDocGroups.ADMIN_LOVE_DESC)
@RestController
@RequestMapping("/api/v1/admin/milestones")
@RequiredArgsConstructor
public class AdminMilestoneController {

    private final AdminMilestoneService adminMilestoneService;

    /** keyword (code, name), status, rewardType, sort (days | code | name, asc / desc), fromDate / toDate (created). Paging: page (zero-based), size. */
    @Operation(summary = "Danh sách cột mốc",
            description = "keyword: mã, tên; status; rewardType: voucher | points | gift; sort: days | code | name; fromDate / toDate (yyyy-MM-dd): ngày tạo.")
    @GetMapping
    public ApiResponse<PageResponse<AdminMilestoneResponse>> getMilestones(@RequestParam(required = false) String keyword,
                                                                           @RequestParam(required = false) String status,
                                                                           @RequestParam(required = false) String rewardType,
                                                                           @RequestParam(required = false) String sort,
                                                                           @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
                                                                           @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
                                                                           @RequestParam(defaultValue = "0") int page,
                                                                           @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(adminMilestoneService.list(keyword, status, rewardType, sort, fromDate, toDate, page, size));
    }

    @Operation(summary = "Chi tiết cột mốc")
    @GetMapping("/{milestoneId}")
    public ApiResponse<AdminMilestoneResponse> getMilestone(@PathVariable Integer milestoneId) {
        return ApiResponse.success(adminMilestoneService.get(milestoneId));
    }

    /** Couples that reached the milestone, paged. */
    @Operation(summary = "Cặp đôi đã đạt cột mốc",
            description = "Kèm trạng thái nhận quà. Phân trang.")
    @GetMapping("/{milestoneId}/couples")
    public ApiResponse<PageResponse<MilestoneCoupleResponse>> getMilestoneCouples(@PathVariable Integer milestoneId,
                                                                                  @RequestParam(required = false) String keyword,
                                                                                  @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
                                                                                  @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
                                                                                  @RequestParam(defaultValue = "0") int page,
                                                                                  @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(adminMilestoneService.couplesOf(milestoneId, keyword, fromDate, toDate, page, size));
    }

    @Operation(summary = "Thêm cột mốc",
            description = "Mã CM001 tự sinh.")
    @PostMapping
    public ApiResponse<AdminMilestoneResponse> createMilestone(@Valid @RequestBody MilestoneUpsertRequest request) {
        AdminMilestoneResponse milestone = adminMilestoneService.create(request);
        return new ApiResponse<>(true, "Đã tạo cột mốc " + milestone.milestoneCode(), milestone);
    }

    @Operation(summary = "Sửa cột mốc",
            description = "Đã có cặp đôi đạt: không đổi được số ngày và phần thưởng (409), chỉ đổi tên, mô tả, bật / tắt.")
    @PutMapping("/{milestoneId}")
    public ApiResponse<AdminMilestoneResponse> updateMilestone(@PathVariable Integer milestoneId,
                                                               @Valid @RequestBody MilestoneUpsertRequest request) {
        return new ApiResponse<>(true, "Đã cập nhật cột mốc", adminMilestoneService.update(milestoneId, request));
    }

    @Operation(summary = "Bật / tắt cột mốc")
    @PutMapping("/{milestoneId}/status")
    public ApiResponse<AdminMilestoneResponse> updateMilestoneStatus(@PathVariable Integer milestoneId,
                                                                     @Valid @RequestBody MilestoneStatusRequest request) {
        AdminMilestoneResponse milestone = adminMilestoneService.setStatus(milestoneId, request.getIsActive());
        return new ApiResponse<>(true, request.getIsActive() ? "Đã bật cột mốc" : "Đã tắt cột mốc", milestone);
    }
}
