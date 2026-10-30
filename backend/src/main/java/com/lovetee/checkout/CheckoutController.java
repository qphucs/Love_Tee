package com.lovetee.checkout;

import com.lovetee.checkout.dto.*;
import com.lovetee.checkout.service.CheckoutService;
import com.lovetee.checkout.service.InvoiceService;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.voucher.dto.response.AvailableVoucherResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@Tag(name = ApiDocGroups.CART, description = ApiDocGroups.CART_DESC)
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class CheckoutController {

    private final CheckoutService checkoutService;
    private final InvoiceService invoiceService;
    private final SecurityUtils securityUtils;

    @Operation(summary = "Xem trước đơn hàng",
            description = "Tạm tính, phí ship, giảm giá từ voucher, tổng tiền của các dòng giỏ được chọn (cartItemIds; bỏ trống = cả giỏ). Từ chối khi dòng được chọn đã ngừng bán.")
    @PostMapping("/checkout/preview")
    public ApiResponse<CheckoutPreviewResponse> preview(@RequestBody(required = false) CheckoutPreviewRequest body) {
        CheckoutPreviewResponse response = checkoutService.previewCheckout(securityUtils.getCurrentCustomerId(), body);
        return ApiResponse.success(response);
    }

    /** Voucher picker of the cart checkout: discount for this cart or the reason a voucher cannot be used. */
    @Operation(summary = "Voucher dùng được cho giỏ hiện tại",
            description = "Mỗi voucher kèm số tiền giảm cho giỏ này, hoặc lý do chưa dùng được.")
    @GetMapping("/checkout/vouchers")
    public ApiResponse<List<AvailableVoucherResponse>> getCheckoutVouchers(
            @RequestParam(required = false) List<Long> cartItemIds) {
        return ApiResponse.success(checkoutService.voucherOptions(securityUtils.getCurrentCustomerId(), cartItemIds));
    }

    @Operation(summary = "Đặt đơn online",
            description = "Tạo hoá đơn trạng thái pending từ các dòng giỏ được chọn (cartItemIds; bỏ trống = cả giỏ); dòng không chọn vẫn ở lại giỏ. Tồn kho tổng bị trừ khi đơn được xác nhận.")
    @PostMapping("/invoices")
    public ApiResponse<CreateInvoiceResponse> createInvoice(@RequestBody(required = false) CreateInvoiceRequest body) {
        CreateInvoiceResponse response = invoiceService.createInvoice(securityUtils.getCurrentCustomerId(), body);
        return ApiResponse.success(response);
    }

    @Operation(summary = "Đơn hàng của tôi")
    @GetMapping("/me/invoices")
    public ApiResponse<List<InvoiceDetailResponse>> getMyInvoices() {
        List<InvoiceDetailResponse> responses = invoiceService.getMyInvoices(securityUtils.getCurrentCustomerId());
        return ApiResponse.success(responses);
    }

    @Operation(summary = "Chi tiết một đơn của tôi")
    @GetMapping("/me/invoices/{invoiceId}")
    public ApiResponse<InvoiceDetailResponse> getMyInvoice(@PathVariable Long invoiceId) {
        InvoiceDetailResponse response = invoiceService.getMyInvoice(securityUtils.getCurrentCustomerId(), invoiceId);
        return ApiResponse.success(response);
    }

    @Operation(summary = "Khách huỷ đơn",
            description = "Chỉ khi đơn đang pending hoặc confirmed. Đơn đã trừ kho được cộng lại kho; voucher được trả lại.")
    @PutMapping("/me/invoices/{invoiceId}/cancel")
    public ApiResponse<InvoiceDetailResponse> cancelMyInvoice(
            @PathVariable Long invoiceId,
            @RequestBody(required = false) CancelInvoiceRequest body) {
        InvoiceDetailResponse response =
                invoiceService.cancelMyInvoice(securityUtils.getCurrentCustomerId(), securityUtils.getCurrentAccountId(),
                        invoiceId, body);
        return ApiResponse.success(response);
    }
}
