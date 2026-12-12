package com.lovetee.pos;

import com.lovetee.checkout.dto.AdminInvoiceDetailResponse;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.pos.dto.PosDtos.*;
import com.lovetee.pos.service.PosSaleHoldService;
import com.lovetee.pos.service.PosService;
import com.lovetee.staff.StaffAccessService;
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
    private final PosSaleHoldService saleHoldService;
    private final StaffAccessService staffAccessService;

    /** The seller's staff id: the holds belong to the staff member. */
    private Integer staffIdOf() {
        return staffAccessService.sellerOf(securityUtils.getCurrentUser()).staffId();
    }

    /** keyword: product name or SKU. */
    @Operation(summary = "Tìm sản phẩm bán tại quầy",
            description = "keyword: tên hoặc SKU. stock = số tồn, reserved = đang giữ cho đơn online chờ xác nhận; không có sản phẩm đã ngừng bán.")
    @GetMapping("/products")
    public ApiResponse<List<PosProduct>> getProducts(@RequestParam(required = false) String keyword) {
        return ApiResponse.success(posService.products(securityUtils.getCurrentUser(), keyword));
    }

    /** Exact SKU (scanner + Enter). */
    @Operation(summary = "Tra SKU (máy quét)",
            description = "Khớp chính xác SKU.")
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
            description = "Nhân viên đăng nhập là bán được, không cần mở ca. Thanh toán: cash, bank_transfer (thẻ card_pos không còn nhận → 400). Trừ tồn cửa hàng và ghi sổ kho (pos_sale) trong cùng một transaction.")
    @PostMapping("/invoices")
    public ApiResponse<AdminInvoiceDetailResponse> checkout(@Valid @RequestBody OrderRequest request) {
        return new ApiResponse<>(true, "Thanh toán thành công", posService.checkout(securityUtils.getCurrentUser(), request));
    }

    @Operation(summary = "Đơn tại quầy đang giữ",
            description = "Các đơn (tab) chưa thanh toán của nhân viên đăng nhập, kèm hạn 30 phút.")
    @GetMapping("/holds")
    public ApiResponse<List<SaleHoldResponse>> openHolds() {
        return ApiResponse.success(saleHoldService.open(staffIdOf()));
    }

    @Operation(summary = "Mở hạn 30 phút cho một đơn tại quầy")
    @PostMapping("/holds/{key}")
    public ApiResponse<SaleHoldResponse> startHold(@PathVariable String key) {
        return ApiResponse.success(saleHoldService.start(staffIdOf(), key));
    }

    @Operation(summary = "Gia hạn thêm 30 phút cho một đơn tại quầy")
    @PostMapping("/holds/{key}/extend")
    public ApiResponse<SaleHoldResponse> extendHold(@PathVariable String key) {
        return ApiResponse.success(saleHoldService.extend(staffIdOf(), key));
    }

    @Operation(summary = "Đóng đơn tại quầy (bỏ hạn)")
    @DeleteMapping("/holds/{key}")
    public ApiResponse<Void> closeHold(@PathVariable String key) {
        saleHoldService.close(staffIdOf(), key);
        return ApiResponse.success(null);
    }
}
