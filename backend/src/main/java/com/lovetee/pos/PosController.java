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

/** Selling at the counter (staff and admins with a staff profile; the store is the seller's store). */
@RestController
@RequestMapping("/api/v1/pos")
@RequiredArgsConstructor
public class PosController {

    private final PosService posService;
    private final SecurityUtils securityUtils;

    /** The open shift of the signed-in seller; data null when there is none. */
    @GetMapping("/shifts/current")
    public ApiResponse<ShiftView> getCurrentShift() {
        return ApiResponse.success(posService.currentShift(securityUtils.getCurrentUser()));
    }

    @PostMapping("/shifts/open")
    public ApiResponse<ShiftView> openShift(@Valid @RequestBody OpenShiftRequest request) {
        return new ApiResponse<>(true, "Đã mở ca", posService.openShift(securityUtils.getCurrentUser(), request));
    }

    @PutMapping("/shifts/{shiftId}/close")
    public ApiResponse<ShiftView> closeShift(@PathVariable Integer shiftId, @Valid @RequestBody CloseShiftRequest request) {
        return new ApiResponse<>(true, "Đã đóng ca", posService.closeShift(securityUtils.getCurrentUser(), shiftId, request));
    }

    /** keyword: product name, SKU or barcode. */
    @GetMapping("/products")
    public ApiResponse<List<PosProduct>> getProducts(@RequestParam(required = false) String keyword) {
        return ApiResponse.success(posService.products(securityUtils.getCurrentUser(), keyword));
    }

    /** Exact SKU or barcode (scanner + Enter). */
    @GetMapping("/variants/lookup")
    public ApiResponse<PosVariant> lookup(@RequestParam String code) {
        return ApiResponse.success(posService.lookup(securityUtils.getCurrentUser(), code));
    }

    /** Totals of the counter cart (prices and vouchers computed by the backend). */
    @PostMapping("/quote")
    public ApiResponse<Quote> quote(@Valid @RequestBody OrderRequest request) {
        return ApiResponse.success(posService.quote(securityUtils.getCurrentUser(), request));
    }

    @PostMapping("/invoices")
    public ApiResponse<AdminInvoiceDetailResponse> checkout(@Valid @RequestBody OrderRequest request) {
        return new ApiResponse<>(true, "Thanh toán thành công", posService.checkout(securityUtils.getCurrentUser(), request));
    }
}
