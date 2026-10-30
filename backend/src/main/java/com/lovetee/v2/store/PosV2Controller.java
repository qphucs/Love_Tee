package com.lovetee.v2.store;

import com.lovetee.checkout.dto.AdminInvoiceDetailResponse;
import com.lovetee.common.response.ApiVersion;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.pos.dto.PosDtos.*;
import com.lovetee.pos.service.PosService;
import com.lovetee.voucher.dto.response.AvailableVoucherResponse;
import com.lovetee.voucher.service.VoucherService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.net.URI;
import java.util.List;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import io.swagger.v3.oas.annotations.responses.ApiResponse;

/** API v2, selling at the counter (staff and admin). One shop, one stock shared with online orders. */
@Tag(name = ApiDocGroups.POS, description = ApiDocGroups.POS_DESC)
@RestController
@RequestMapping(ApiVersion.V2 + "/pos")
@RequiredArgsConstructor
public class PosV2Controller {

    private final PosService posService;
    private final VoucherService voucherService;
    private final SecurityUtils securityUtils;

    /** The open shift of the signed-in seller; 204 when there is none. */
    @Operation(summary = "Ca đang mở của tôi",
            description = "204 khi chưa mở ca (v1 trả data = null). v1: GET /pos/shifts/current",
            responses = {@ApiResponse(responseCode = "200", description = "Thành công"), @ApiResponse(responseCode = "204", description = "Không có nội dung")})
    @GetMapping("/shifts/current")
    public ResponseEntity<ShiftView> currentShift() {
        ShiftView shift = posService.currentShift(securityUtils.getCurrentUser());
        return shift == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(shift);
    }

    /** Opens a shift with the cash in the drawer: 201 (409 when one is already open). */
    @Operation(summary = "Mở ca",
            description = "201. { initialCash }; đang có ca mở → 409. v1: POST /pos/shifts/open",
            responses = {@ApiResponse(responseCode = "201", description = "Đã tạo (header Location trỏ tới tài nguyên mới)")})
    @PostMapping("/shifts")
    public ResponseEntity<ShiftView> openShift(@Valid @RequestBody OpenShiftRequest request) {
        ShiftView shift = posService.openShift(securityUtils.getCurrentUser(), request);
        return ResponseEntity.created(URI.create(ApiVersion.V2 + "/pos/shifts/current")).body(shift);
    }

    /** Counted cash and note; the expected cash and the difference are computed by the server. */
    @Operation(summary = "Đóng ca",
            description = "Hành động: { actualCash, note }; trả tiền dự kiến và chênh lệch. v1: PUT /pos/shifts/{id}/close")
    @PostMapping("/shifts/{shiftId}/actions/close")
    public ShiftView closeShift(@PathVariable Integer shiftId, @Valid @RequestBody CloseShiftRequest request) {
        return posService.closeShift(securityUtils.getCurrentUser(), shiftId, request);
    }

    /** keyword: product name, SKU or barcode; products for sale with their stock and the quantity held for online orders. */
    @Operation(summary = "Tìm sản phẩm bán tại quầy",
            description = "Mảng; keyword: tên, SKU, mã vạch. v1: GET /pos/products")
    @GetMapping("/products")
    public List<PosProduct> products(@RequestParam(required = false) String keyword) {
        return posService.products(securityUtils.getCurrentUser(), keyword);
    }

    /** Exact SKU or barcode (scanner + Enter); 404 when nothing matches. */
    @Operation(summary = "Tra SKU / mã vạch (máy quét)",
            description = "Không có → 404. v1: GET /pos/variants/lookup?code=")
    @GetMapping("/variants/by-code/{code}")
    public PosVariant variantByCode(@PathVariable String code) {
        return posService.lookup(securityUtils.getCurrentUser(), code);
    }

    /**
     * Vouchers the cashier can pick for the customer at the counter (instead of typing a code): the customer's own and
     * couple vouchers and the public codes not used yet, each with its discount for this subtotal or why it cannot be
     * used. No shipping at the counter, so free-shipping vouchers are left out.
     */
    @Operation(summary = "Voucher dùng được cho khách tại quầy",
            description = "Mảng; customerId = khách đang bán (bỏ trống = khách lẻ: trả các voucher công khai đang chạy của "
                    + "Quản lý voucher, chưa áp dụng được vì voucher gắn với khách), subtotal = tạm tính của giỏ. Mỗi "
                    + "voucher có eligible, discountAmount hoặc reason (lý do chưa dùng được), recommended = giảm nhiều nhất. "
                    + "Voucher miễn phí vận chuyển không có ở quầy.")
    @GetMapping("/vouchers")
    public List<AvailableVoucherResponse> vouchers(@RequestParam(required = false) Integer customerId,
                                                   @RequestParam(defaultValue = "0") BigDecimal subtotal) {
        List<AvailableVoucherResponse> options = customerId == null
                ? voucherService.runningPublicOptions("Chọn khách hàng để áp dụng")
                : voucherService.checkoutOptions(customerId, subtotal.max(BigDecimal.ZERO), BigDecimal.ZERO);
        return options.stream().filter(option -> !"free_shipping".equals(option.discountType())).toList();
    }

    /** Totals of the counter cart: prices and vouchers computed by the server, nothing saved. */
    @Operation(summary = "Tính tiền giỏ tại quầy",
            description = "Giá và voucher do server tính, không lưu gì. v1: POST /pos/quote")
    @PostMapping("/quote")
    public Quote quote(@Valid @RequestBody OrderRequest request) {
        return posService.quote(securityUtils.getCurrentUser(), request);
    }

    /** Pays the counter cart: 201 with the invoice detail (receipt), stock taken in the same transaction. */
    @Operation(summary = "Lập hoá đơn tại quầy",
            description = "201 + Location /api/v2/staff/invoices/{id}; trả chi tiết để in bill. v1: POST /pos/invoices",
            responses = {@ApiResponse(responseCode = "201", description = "Đã tạo (header Location trỏ tới tài nguyên mới)")})
    @PostMapping("/invoices")
    public ResponseEntity<AdminInvoiceDetailResponse> checkout(@Valid @RequestBody OrderRequest request) {
        AdminInvoiceDetailResponse invoice = posService.checkout(securityUtils.getCurrentUser(), request);
        return ResponseEntity.created(URI.create(ApiVersion.V2 + "/staff/invoices/" + invoice.getInvoice().getInvoiceId()))
                .body(invoice);
    }
}
