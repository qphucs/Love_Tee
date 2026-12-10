package com.lovetee.voucher.controller;

import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.voucher.dto.request.VoucherStatusRequest;
import com.lovetee.voucher.dto.request.VoucherUpsertRequest;
import com.lovetee.voucher.dto.response.AdminVoucherDtos.VoucherDetail;
import com.lovetee.voucher.dto.response.AdminVoucherDtos.VoucherInvoice;
import com.lovetee.voucher.dto.response.AdminVoucherResponse;
import com.lovetee.voucher.dto.response.AdminVoucherStatsResponse;
import com.lovetee.voucher.service.AdminVoucherService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDate;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/** Voucher administration (admin only). */
@Tag(name = ApiDocGroups.ADMIN_VOUCHER, description = ApiDocGroups.ADMIN_VOUCHER_DESC)
@RestController
@RequestMapping("/api/v1/admin/vouchers")
@RequiredArgsConstructor
public class AdminVoucherController {

    private final AdminVoucherService adminVoucherService;

    @Operation(summary = "Danh sách voucher",
            description = "Lọc nhóm (group: discount | shipping | gift), loại giảm, kênh (channel: all | online | pos; online / pos gồm cả voucher dùng mọi kênh), chỉ đơn đầu tiên, công khai, bật / tắt, chỉ cặp đôi, state: running | upcoming | expired; sort: code | startDate | endDate | usedCount.")
    @GetMapping
    public ApiResponse<PageResponse<AdminVoucherResponse>> getVouchers(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) Boolean isActive,
            @RequestParam(required = false) String discountType,
            @RequestParam(required = false) String group,
            @RequestParam(required = false) String channel,
            @RequestParam(required = false) Boolean firstOrderOnly,
            @RequestParam(required = false) Boolean isPublic,
            @RequestParam(required = false) Boolean isCoupleOnly,
            @RequestParam(required = false) String state,
            @RequestParam(required = false) String sort,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(adminVoucherService.search(keyword, isActive, discountType, group, channel,
                firstOrderOnly, isPublic, isCoupleOnly, state, sort, fromDate, toDate, page, size));
    }

    @Operation(summary = "Số liệu voucher",
            description = "Tổng, đang chạy, sắp hết hạn, tổng lượt dùng.")
    @GetMapping("/stats")
    public ApiResponse<AdminVoucherStatsResponse> getStats() {
        return ApiResponse.success(adminVoucherService.stats());
    }

    /** The voucher and its usage (issued, invoices, money saved). */
    @Operation(summary = "Chi tiết voucher",
            description = "Kèm thống kê: đã cấp, số hoá đơn đã dùng, tổng tiền đã giảm (không tính hoá đơn huỷ / hoàn).")
    @GetMapping("/{voucherId}")
    public ApiResponse<VoucherDetail> getVoucher(@PathVariable Integer voucherId) {
        return ApiResponse.success(adminVoucherService.get(voucherId));
    }

    @Operation(summary = "Hoá đơn đã dùng voucher",
            description = "Phân trang, mới nhất trước.")
    @GetMapping("/{voucherId}/invoices")
    public ApiResponse<PageResponse<VoucherInvoice>> getInvoices(@PathVariable Integer voucherId,
                                                                @RequestParam(defaultValue = "0") int page,
                                                                @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(adminVoucherService.invoices(voucherId, page, size));
    }

    @Operation(summary = "Tạo voucher",
            description = "code để trống thì tự sinh VC000001. Giảm %: 1–100 và bắt buộc mức giảm tối đa. Giảm tiền: discountValue > 0. Miễn phí ship: chỉ maxDiscountAmount (trống = toàn bộ), kênh luôn online. Quà tặng: giftVariantId (quà đang bật) + giftQuantity 1–5. channel: all | online | pos; firstOrderOnly. endDate sau startDate.")
    @PostMapping
    public ApiResponse<AdminVoucherResponse> createVoucher(@Valid @RequestBody VoucherUpsertRequest request) {
        AdminVoucherResponse voucher = adminVoucherService.create(request);
        return new ApiResponse<>(true, "Đã tạo voucher " + voucher.code(), voucher);
    }

    @Operation(summary = "Sửa voucher",
            description = "Mã không đổi được. Voucher đã dùng / đã cấp: chỉ gia hạn ngày kết thúc, tăng giới hạn lượt dùng, bật / tắt; đổi trường khác → 409 kèm danh sách trường bị khoá.")
    @PutMapping("/{voucherId}")
    public ApiResponse<AdminVoucherResponse> updateVoucher(@PathVariable Integer voucherId,
                                                           @Valid @RequestBody VoucherUpsertRequest request) {
        return new ApiResponse<>(true, "Đã cập nhật voucher", adminVoucherService.update(voucherId, request));
    }

    @Operation(summary = "Bật / tắt voucher",
            description = "409 khi voucher đang là quà của cột mốc đang bật.")
    @PutMapping("/{voucherId}/status")
    public ApiResponse<AdminVoucherResponse> updateVoucherStatus(@PathVariable Integer voucherId,
                                                                 @Valid @RequestBody VoucherStatusRequest request) {
        AdminVoucherResponse voucher = adminVoucherService.setStatus(voucherId, request.getIsActive());
        return new ApiResponse<>(true, request.getIsActive() ? "Đã bật voucher" : "Đã tắt voucher", voucher);
    }
}
