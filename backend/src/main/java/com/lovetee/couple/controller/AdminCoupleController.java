package com.lovetee.couple.controller;

import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.couple.dto.response.AdminCoupleDetailResponse;
import com.lovetee.couple.dto.response.AdminCoupleSummaryResponse;
import com.lovetee.couple.service.AdminCoupleService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/** Couples seen by the shop (read only, admin area). */
@Tag(name = ApiDocGroups.ADMIN_LOVE, description = ApiDocGroups.ADMIN_LOVE_DESC)
@RestController
@RequestMapping("/api/v1/admin/couples")
@RequiredArgsConstructor
public class AdminCoupleController {

    private final AdminCoupleService adminCoupleService;

    /** keyword: couple name, member name, phone or customer code; status: active | pending | archived. */
    @Operation(summary = "Danh sách cặp đôi",
            description = "keyword: tên cặp đôi, tên / SĐT thành viên, mã khách; status: active | pending | archived.")
    @GetMapping
    public ApiResponse<PageResponse<AdminCoupleSummaryResponse>> getCouples(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(adminCoupleService.search(keyword, status, page, size));
    }

    @Operation(summary = "Chi tiết cặp đôi")
    @GetMapping("/{coupleId}")
    public ApiResponse<AdminCoupleDetailResponse> getCouple(@PathVariable Integer coupleId) {
        return ApiResponse.success(adminCoupleService.detail(coupleId));
    }
}
