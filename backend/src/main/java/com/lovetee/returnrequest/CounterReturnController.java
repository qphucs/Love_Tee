package com.lovetee.returnrequest;

import com.lovetee.common.apidoc.ApiDocGroups;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.returnrequest.CounterReturnDtos.*;
import com.lovetee.returnrequest.ReturnRequestDtos.View;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

/** Counter returns / exchanges: the seller asks, the admin approves (admin return-requests screen), the seller completes. */
@Tag(name = ApiDocGroups.POS, description = ApiDocGroups.POS_DESC)
@RestController
@RequestMapping("/api/v1/pos/return-requests")
@RequiredArgsConstructor
public class CounterReturnController {

    private final CounterReturnService service;
    private final SecurityUtils securityUtils;

    @Operation(summary = "Tra hoá đơn để đổi / trả tại quầy",
            description = "Hoá đơn quầy hoặc đơn online đã giao, trong 7 ngày: từng dòng còn trả được, tài khoản ngân hàng đã xác minh "
                    + "của khách, yêu cầu đang mở nếu có.")
    @GetMapping("/lookup/{invoiceCode}")
    public ApiResponse<Lookup> lookup(@PathVariable String invoiceCode) {
        return ApiResponse.success(service.lookup(securityUtils.getCurrentUser(), invoiceCode));
    }

    @Operation(summary = "Gửi yêu cầu đổi / trả cho admin duyệt",
            description = "Cần đang mở ca. Chưa nhập kho, chưa hoàn tiền cho tới khi admin duyệt và quầy bấm Hoàn tất.")
    @PostMapping
    public ApiResponse<View> create(@Valid @RequestBody Create request) {
        return ApiResponse.success(service.create(securityUtils.getCurrentUser(), request));
    }

    @Operation(summary = "Yêu cầu đổi / trả tại quầy", description = "Nhân viên: của mình; admin: tất cả. status để lọc.")
    @GetMapping
    public ApiResponse<PageResponse<View>> mine(@RequestParam(required = false) String status,
                                                @RequestParam(defaultValue = "0") int page,
                                                @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(service.mine(securityUtils.getCurrentUser(), status, page, size));
    }

    @Operation(summary = "Hoàn tất yêu cầu đã duyệt",
            description = "Cần đang mở ca: nhập lại hàng (hàng lỗi huỷ), hoàn tiền mặt từ két ca này hoặc tạo phiếu chờ chuyển khoản, "
                    + "lập hoá đơn đổi theo giá hiện tại (payments = phần khách trả thêm).")
    @PostMapping("/{requestId}/complete")
    public ApiResponse<Completed> complete(@PathVariable Integer requestId, @Valid @RequestBody(required = false) Complete body) {
        return ApiResponse.success(service.complete(securityUtils.getCurrentUser(), requestId, body));
    }

    @Operation(summary = "Huỷ yêu cầu chưa hoàn tất", description = "Người lập hoặc admin.")
    @DeleteMapping("/{requestId}")
    public ApiResponse<View> cancel(@PathVariable Integer requestId) {
        return ApiResponse.success(service.cancel(securityUtils.getCurrentUser(), requestId));
    }
}
