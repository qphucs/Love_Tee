package com.lovetee.couple.controller;

import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.couple.dto.response.AdminCoupleDetailResponse;
import com.lovetee.couple.dto.response.AdminCoupleSummaryResponse;
import com.lovetee.couple.service.AdminCoupleService;
import com.lovetee.couple.service.CoupleCareService;
import com.lovetee.couple.dto.request.AdminLoveStartRequest;
import com.lovetee.couple.dto.request.CoupleGreetingRequest;
import com.lovetee.couple.dto.response.CoupleMomentResponse;
import com.lovetee.common.util.SecurityUtils;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.*;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/** Couples seen by the shop (admin area): list, detail, anniversary calendar and greetings. */
@Tag(name = ApiDocGroups.ADMIN_LOVE, description = ApiDocGroups.ADMIN_LOVE_DESC)
@RestController
@RequestMapping("/api/v1/admin/couples")
@RequiredArgsConstructor
public class AdminCoupleController {

    private final AdminCoupleService adminCoupleService;
    private final CoupleCareService coupleCareService;
    private final SecurityUtils securityUtils;

    /** keyword: couple name, member name, phone or customer code; status: active | pending | archived; fromDate / toDate: created. */
    @Operation(summary = "Danh sách cặp đôi",
            description = "keyword: tên cặp đôi, tên / SĐT thành viên, mã khách; status: active | pending | archived; fromDate / toDate (yyyy-MM-dd): ngày tạo.")
    @GetMapping
    public ApiResponse<PageResponse<AdminCoupleSummaryResponse>> getCouples(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(adminCoupleService.search(keyword, status, fromDate, toDate, page, size));
    }

    @Operation(summary = "Chi tiết cặp đôi",
            description = "Kèm insight: đơn của hai người từ khi ghép đôi, tổng chi tiêu chung, size hay mua, mốc sắp tới.")
    @GetMapping("/{coupleId}")
    public ApiResponse<AdminCoupleDetailResponse> getCouple(@PathVariable Integer coupleId) {
        return ApiResponse.success(adminCoupleService.detail(coupleId));
    }

    /** "Lịch kỷ niệm": active couples whose next moment comes within days (0 to 90), soonest first. */
    /** Moves the start of an active couple's love-day counter (also more than a year back). */
    @Operation(summary = "Sửa ngày bắt đầu yêu",
            description = "{ loveStartDate (yyyy-MM-dd, không ở tương lai) }: số ngày yêu đếm lại từ 00:00 ngày đó, mốc đủ ngày được trao ngay. "
                    + "Chỉ cặp đang yêu; không được lùi số ngày yêu xuống dưới mốc đã đạt.")
    @PutMapping("/{coupleId}/love-start")
    public ApiResponse<AdminCoupleDetailResponse> changeLoveStart(@PathVariable Integer coupleId,
                                                                 @Valid @RequestBody AdminLoveStartRequest request) {
        return new ApiResponse<>(true, "Đã cập nhật ngày bắt đầu yêu",
                adminCoupleService.changeLoveStart(coupleId, request.loveStartDate()));
    }

    @Operation(summary = "Lịch kỷ niệm",
            description = "Cặp đôi sắp tới cột mốc Love Milestone hoặc tròn năm yêu trong days ngày (0-90), kèm đã gửi lời chúc chưa.")
    @GetMapping("/upcoming")
    public ApiResponse<List<CoupleMomentResponse>> getUpcoming(@RequestParam(defaultValue = "30") int days) {
        return ApiResponse.success(coupleCareService.upcoming(days));
    }

    /** Greets both members for their next moment (notification + optional shared voucher); once per moment. */
    @Operation(summary = "Gửi lời chúc kỷ niệm",
            description = "{ message, voucherId? }: thông báo cho cả hai, tặng voucher dùng chung nếu chọn. Mỗi mốc chỉ gửi một lần (409).")
    @PostMapping("/{coupleId}/greetings")
    public ApiResponse<CoupleMomentResponse> greet(@PathVariable Integer coupleId,
                                                   @Valid @RequestBody CoupleGreetingRequest request) {
        return new ApiResponse<>(true, "Đã gửi lời chúc", coupleCareService.greet(securityUtils.getCurrentAccountId(),
                coupleId, request.getMessage(), request.getVoucherId()));
    }
}
