package com.lovetee.pos;

import com.lovetee.checkout.dto.AdminInvoiceDetailResponse;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.pos.dto.PosDtos.*;
import com.lovetee.pos.service.PosService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/** Selling at the counter (staff and admins; every admin has a staff profile). One stock shared with online orders. */
@Tag(name = ApiDocGroups.POS, description = ApiDocGroups.POS_DESC)
@RestController
@RequestMapping("/api/v1/pos")
@RequiredArgsConstructor
public class PosController {

    private final PosService posService;
    private final SecurityUtils securityUtils;

    /** The open shift of the signed-in seller; data null when there is none. */
    @Operation(summary = "Ca đang mở của tôi",
            description = "data = null khi chưa mở ca.")
    @GetMapping("/shifts/current")
    public ApiResponse<ShiftView> getCurrentShift() {
        return ApiResponse.success(posService.currentShift(securityUtils.getCurrentUser()));
    }

    @Operation(summary = "Mở ca",
            description = "Nhập tiền mặt đầu ca. Nhân viên đã nghỉ việc không mở ca được.")
    @PostMapping("/shifts/open")
    public ApiResponse<ShiftView> openShift(@Valid @RequestBody OpenShiftRequest request) {
        return new ApiResponse<>(true, "Đã mở ca", posService.openShift(securityUtils.getCurrentUser(), request));
    }

    @Operation(summary = "Đóng ca",
            description = "Nhập tiền mặt thực tế; hệ thống tính tiền dự kiến và chênh lệch.")
    @PutMapping("/shifts/{shiftId}/close")
    public ApiResponse<ShiftView> closeShift(@PathVariable Integer shiftId, @Valid @RequestBody CloseShiftRequest request) {
        return new ApiResponse<>(true, "Đã đóng ca", posService.closeShift(securityUtils.getCurrentUser(), shiftId, request));
    }

    /** keyword: product name, SKU or barcode. */
    @Operation(summary = "Tìm sản phẩm bán tại quầy",
            description = "keyword: tên, SKU hoặc mã vạch. stock = tồn kho, reserved = đang giữ cho đơn online chờ xác nhận; không có sản phẩm đã ngừng bán.")
    @GetMapping("/products")
    public ApiResponse<List<PosProduct>> getProducts(@RequestParam(required = false) String keyword) {
        return ApiResponse.success(posService.products(securityUtils.getCurrentUser(), keyword));
    }

    /** Exact SKU or barcode (scanner + Enter). */
    @Operation(summary = "Tra SKU / mã vạch (máy quét)",
            description = "Khớp chính xác SKU hoặc mã vạch.")
    @GetMapping("/variants/lookup")
    public ApiResponse<PosVariant> lookup(@RequestParam String code) {
        return ApiResponse.success(posService.lookup(securityUtils.getCurrentUser(), code));
    }

    /** Totals of the counter cart (prices and vouchers computed by the backend). */
    @Operation(summary = "Tính tiền giỏ tại quầy",
            description = "Giá và voucher do backend tính (quầy không gửi giá).")
    @PostMapping("/quote")
    public ApiResponse<Quote> quote(@Valid @RequestBody OrderRequest request) {
        return ApiResponse.success(posService.quote(securityUtils.getCurrentUser(), request));
    }

    @Operation(summary = "Lập hoá đơn tại quầy",
            description = "Cần ca đang mở. Trừ tồn cửa hàng và ghi sổ kho (pos_sale) trong cùng một transaction.")
    @PostMapping("/invoices")
    public ApiResponse<AdminInvoiceDetailResponse> checkout(@Valid @RequestBody OrderRequest request) {
        return new ApiResponse<>(true, "Thanh toán thành công", posService.checkout(securityUtils.getCurrentUser(), request));
    }
}
