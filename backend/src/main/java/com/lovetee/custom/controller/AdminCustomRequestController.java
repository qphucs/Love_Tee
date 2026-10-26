package com.lovetee.custom.controller;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.custom.dto.request.AdminCustomStatusRequest;
import com.lovetee.custom.dto.request.FeeRuleUpdateRequest;
import com.lovetee.custom.dto.response.CustomRequestDetailResponse;
import com.lovetee.custom.dto.response.CustomRequestStatsResponse;
import com.lovetee.custom.dto.response.CustomRequestSummaryResponse;
import com.lovetee.custom.dto.response.FeeRuleResponse;
import com.lovetee.custom.service.AdminCustomRequestService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/**
 * Admin custom requests: list, detail, status changes and fee rules (admin only)
 * (enforced in SecurityConfig and again in the service). Detail and timeline use GET /custom-requests/{id}.
 */
@Tag(name = ApiDocGroups.ADMIN_CUSTOM, description = ApiDocGroups.ADMIN_CUSTOM_DESC)
@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
public class AdminCustomRequestController {

    private final AdminCustomRequestService adminCustomRequestService;
    private final SecurityUtils securityUtils;

    /**
     * status: codes separated by commas; keyword: request code, customer name/phone/email, product, couple name;
     * fromDate/toDate: yyyy-MM-dd; queue: awaiting_invoice | ready_to_print.
     */
    @Operation(summary = "Danh sách yêu cầu custom",
            description = "status: các mã cách nhau dấu phẩy; keyword: mã yêu cầu, tên / SĐT / email khách, sản phẩm, tên cặp đôi; fromDate / toDate; queue: awaiting_invoice | ready_to_print.")
    @GetMapping("/custom-requests")
    public ApiResponse<PageResponse<CustomRequestSummaryResponse>> search(
            @RequestParam(required = false) List<String> status,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required = false) String queue,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        AdminCustomRequestService.SearchCriteria criteria = new AdminCustomRequestService.SearchCriteria(
                status, keyword, fromDate, toDate, parseQueue(queue));
        return ApiResponse.success(adminCustomRequestService.search(criteria, page, size));
    }

    @Operation(summary = "Số liệu yêu cầu custom")
    @GetMapping("/custom-requests/stats")
    public ApiResponse<CustomRequestStatsResponse> getStats() {
        return ApiResponse.success(adminCustomRequestService.getStats());
    }

    @Operation(summary = "Đổi trạng thái yêu cầu custom",
            description = "Duyệt, yêu cầu sửa, từ chối, in, hoàn tất; kèm ghi chú và phí phát sinh.")
    @PutMapping("/custom-requests/{customRequestId}/status")
    public ApiResponse<CustomRequestDetailResponse> changeStatus(
            @PathVariable Long customRequestId,
            @Valid @RequestBody AdminCustomStatusRequest body) {
        CustomRequestDetailResponse detail = adminCustomRequestService.changeStatus(securityUtils.getCurrentUser(),
                customRequestId, body);
        return new ApiResponse<>(true, "Đã cập nhật trạng thái yêu cầu", detail);
    }

    @Operation(summary = "Bảng phí custom")
    @GetMapping("/custom-fee-rules")
    public ApiResponse<List<FeeRuleResponse>> getFeeRules() {
        return ApiResponse.success(adminCustomRequestService.getFeeRules());
    }

    @Operation(summary = "Sửa một dòng phí custom")
    @PutMapping("/custom-fee-rules/{ruleId}")
    public ApiResponse<FeeRuleResponse> updateFeeRule(
            @PathVariable Integer ruleId,
            @Valid @RequestBody FeeRuleUpdateRequest body) {
        return new ApiResponse<>(true, "Đã cập nhật bảng phí", adminCustomRequestService.updateFeeRule(ruleId, body));
    }

    private static AdminCustomRequestService.Queue parseQueue(String queue) {
        if (queue == null || queue.isBlank()) {
            return null;
        }
        try {
            return AdminCustomRequestService.Queue.valueOf(queue.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new BadRequestException("Bộ lọc queue không hợp lệ: " + queue);
        }
    }
}
