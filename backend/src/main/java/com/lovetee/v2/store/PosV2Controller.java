package com.lovetee.v2.store;

import com.lovetee.checkout.dto.AdminInvoiceDetailResponse;
import com.lovetee.common.response.ApiVersion;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.pos.dto.PosDtos.*;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.pos.service.PosService;
import com.lovetee.pos.service.PosReturnService;
import com.lovetee.pos.service.PosShiftService;
import com.lovetee.pos.dto.PosShiftDtos;
import com.lovetee.v2.common.V2Page;
import com.lovetee.v2.common.V2Paging;
import java.time.LocalDate;
import com.lovetee.pos.dto.PosReturnDtos;
import com.lovetee.pos.service.PosTransferService;
import com.lovetee.pos.service.PosTransferSimulator;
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
    private final PosTransferService posTransferService;
    private final PosReturnService posReturnService;
    private final PosShiftService posShiftService;
    /** Absent in prod (@Profile("!prod")). */
    private final java.util.Optional<PosTransferSimulator> simulator;
    private final SecurityUtils securityUtils;

    // ---------------------------------------------------------------- shifts (mở ca / đóng ca)

    /** The open shift of the signed-in seller; 204 when there is none. */
    @Operation(summary = "Ca đang mở của tôi",
            description = "204 khi chưa mở ca. Tiền mặt phải có = đầu ca + tiền mặt thu − tiền mặt hoàn khách trả hàng.",
            responses = {@ApiResponse(responseCode = "200", description = "Thành công"), @ApiResponse(responseCode = "204", description = "Chưa mở ca")})
    @GetMapping("/shifts/current")
    public ResponseEntity<PosShiftDtos.ShiftView> currentShift() {
        PosShiftDtos.ShiftView shift = posShiftService.currentShift(securityUtils.getCurrentUser());
        return shift == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(shift);
    }

    /** Opens a shift with the cash in the drawer: 201 (409 when one is still open). */
    @Operation(summary = "Mở ca",
            description = "201. { initialCash }; đang có ca chưa đóng → 409. Chưa mở ca thì không bán, không đổi / trả được.",
            responses = {@ApiResponse(responseCode = "201", description = "Đã mở ca")})
    @PostMapping("/shifts")
    public ResponseEntity<PosShiftDtos.ShiftView> openShift(@Valid @RequestBody PosShiftDtos.OpenShiftRequest request) {
        PosShiftDtos.ShiftView shift = posShiftService.openShift(securityUtils.getCurrentUser(), request);
        return ResponseEntity.created(URI.create(ApiVersion.V2 + "/pos/shifts/current")).body(shift);
    }

    /** Counted cash and note; the expected cash and the difference are computed by the server. */
    @Operation(summary = "Đóng ca",
            description = "{ actualCash, note }; lệch với tiền phải có thì bắt buộc ghi chú (400). Nhân viên đóng ca của mình, "
                    + "admin đóng được ca bất kỳ đang mở (ca nhân viên quên đóng).")
    @PostMapping("/shifts/{shiftId}/actions/close")
    public PosShiftDtos.ShiftView closeShift(@PathVariable Integer shiftId,
                                             @Valid @RequestBody PosShiftDtos.CloseShiftRequest request) {
        return posShiftService.closeShift(securityUtils.getCurrentUser(), shiftId, request);
    }

    /** "Lịch sử ca": the admin sees every seller (staffId filters one), a seller only their own shifts. */
    @Operation(summary = "Lịch sử ca",
            description = "Ca mở trong from..to (yyyy-MM-dd), mới nhất trước. Admin xem mọi người (staffId lọc một người), "
                    + "nhân viên chỉ xem ca của mình.")
    @GetMapping("/shifts")
    public V2Page<PosShiftDtos.ShiftView> shiftHistory(@RequestParam(required = false) Integer staffId,
                                                       @RequestParam(required = false) LocalDate from,
                                                       @RequestParam(required = false) LocalDate to,
                                                       @RequestParam(defaultValue = "0") int page,
                                                       @RequestParam(defaultValue = "10") int size) {
        V2Paging paging = V2Paging.of(page, size);
        return V2Page.of(posShiftService.history(securityUtils.getCurrentUser(), staffId, from, to, paging.page(), paging.size()));
    }

    /** Đổi / trả: the counter invoice of the code (typed or scanned from the receipt) and what can still come back. */
    @Operation(summary = "Hoá đơn để đổi / trả",
            description = "Theo mã hoá đơn: từng dòng đã bán, đã trả, còn trả được, giá trị 1 cái (đã trừ phần giảm giá); "
                    + "returnable = false kèm reason khi không đổi / trả được (không phải hoá đơn quầy, đã huỷ / hoàn tiền, quá 7 ngày).")
    @GetMapping("/returns/invoices/{invoiceCode}")
    public PosReturnDtos.ReturnableInvoice returnableInvoice(@PathVariable String invoiceCode) {
        return posReturnService.returnable(securityUtils.getCurrentUser(), invoiceCode);
    }

    /** A return (money back) or an exchange (new goods on a new invoice paid first by the goods given back). */
    @Operation(summary = "Lập phiếu đổi / trả",
            description = "201. { invoiceId, lines: [{ invoiceDetailId, quantity }], reason, refundMethod (cash | bank_transfer), "
                    + "exchangeItems?: [{ variantId, quantity }], payments?: phần khách trả thêm khi đổi sang hàng đắt hơn }. "
                    + "Hàng trả cộng lại tồn.",
            responses = {@ApiResponse(responseCode = "201", description = "Đã tạo")})
    @PostMapping("/returns")
    public ResponseEntity<PosReturnDtos.ReturnResult> createReturn(@Valid @RequestBody PosReturnDtos.ReturnRequest request) {
        return ResponseEntity.status(201).body(posReturnService.createReturn(securityUtils.getCurrentUser(), request));
    }

    /** keyword: product name or SKU; products for sale with their stock and the quantity held for online orders. */
    @Operation(summary = "Tìm sản phẩm bán tại quầy",
            description = "Mảng; keyword: tên, SKU. v1: GET /pos/products")
    @GetMapping("/products")
    public List<PosProduct> products(@RequestParam(required = false) String keyword) {
        return posService.products(securityUtils.getCurrentUser(), keyword);
    }

    /** Exact SKU (scanner + Enter); 404 when nothing matches. */
    @Operation(summary = "Tra SKU (máy quét)",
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
    @Operation(summary = "Voucher tại quầy",
            description = "Mảng: mọi voucher đang chạy của Quản lý voucher. customerId = khách đang bán (bỏ trống = khách lẻ: "
                    + "chưa áp dụng được, voucher gắn với khách); subtotal = tạm tính của giỏ. Mỗi voucher có eligible, "
                    + "discountAmount hoặc reason (lý do chưa dùng được), recommended = giảm nhiều nhất. Voucher miễn phí "
                    + "vận chuyển có trong danh sách nhưng không dùng được ở quầy.")
    @GetMapping("/vouchers")
    public List<AvailableVoucherResponse> vouchers(@RequestParam(required = false) Integer customerId,
                                                   @RequestParam(defaultValue = "0") BigDecimal subtotal) {
        List<AvailableVoucherResponse> forCustomer = customerId == null ? List.of()
                : voucherService.checkoutOptions(customerId, subtotal.max(BigDecimal.ZERO), BigDecimal.ZERO);
        java.util.Set<String> listed = new java.util.HashSet<>();
        List<AvailableVoucherResponse> options = new java.util.ArrayList<>();
        forCustomer.forEach(option -> { listed.add(option.code()); options.add(option); });
        voucherService.runningOptions(customerId != null).stream()
                .filter(option -> !listed.contains(option.code()))
                .forEach(options::add);
        // no shipping at the counter: a free-shipping voucher is listed, never usable here
        return options.stream().map(option -> !"free_shipping".equals(option.discountType()) ? option
                : new AvailableVoucherResponse(option.voucherId(), option.customerVoucherId(), option.code(), option.title(),
                        option.discountType(), option.summary(), option.conditions(), option.isCoupleOnly(), option.source(),
                        option.milestoneName(), option.expiresAt(), false, "Không áp dụng tại quầy (không có phí vận chuyển)",
                        BigDecimal.ZERO, false, null, null, option.label())).toList();
    }

    /** QR bank transfer: a request of the exact amount, shown as a VietQR of the shop account (transfer text = its code). */
    @Operation(summary = "Tạo mã QR chuyển khoản tại quầy",
            description = "201. { amount }: mã LTQ000123 + ảnh VietQR của tài khoản cửa hàng (Cài đặt > Cửa hàng), hiệu lực 15 phút. "
                    + "Tiền về qua webhook thanh toán → status paid. Cửa hàng chưa khai báo tài khoản → 409.",
            responses = {@ApiResponse(responseCode = "201", description = "Đã tạo (header Location trỏ tới tài nguyên mới)")})
    @PostMapping("/transfers")
    public ResponseEntity<PosTransferService.TransferView> createTransfer(@RequestBody TransferRequest request) {
        PosTransferService.TransferView transfer = posTransferService.create(request.amount(), securityUtils.getCurrentUser().accountId());
        return ResponseEntity.created(URI.create(ApiVersion.V2 + "/pos/transfers/" + transfer.transferId())).body(transfer);
    }

    public record TransferRequest(BigDecimal amount) {
    }

    /** Polled every 2 seconds while the QR is on screen: pending → paid (or mismatch / expired). */
    @Operation(summary = "Trạng thái chuyển khoản tại quầy", description = "pending | paid | mismatch | used | expired.")
    @GetMapping("/transfers/{transferId}")
    public PosTransferService.TransferView transfer(@PathVariable Integer transferId) {
        return posTransferService.get(transferId);
    }

    /** Demo only (never in prod): the bank notification the provider would send for this QR. */
    @Operation(summary = "Giả lập khách đã chuyển khoản (demo)",
            description = "Chỉ khi chạy chế độ demo, không có trong môi trường thật: gửi webhook có chữ ký như ngân hàng báo về.")
    @PostMapping("/transfers/{transferId}/actions/simulate-paid")
    public PosTransferService.TransferView simulateTransfer(@PathVariable Integer transferId) {
        return simulator.orElseThrow(() -> new ResourceNotFoundException("Không có chức năng giả lập thanh toán"))
                .simulatePaid(transferId);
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
            description = "201 + Location /api/v2/staff/invoices/{id}; trả chi tiết để in bill. Không cần mở ca. payments[].method: cash | bank_transfer (card_pos → 400). v1: POST /pos/invoices",
            responses = {@ApiResponse(responseCode = "201", description = "Đã tạo (header Location trỏ tới tài nguyên mới)")})
    @PostMapping("/invoices")
    public ResponseEntity<AdminInvoiceDetailResponse> checkout(@Valid @RequestBody OrderRequest request) {
        AdminInvoiceDetailResponse invoice = posService.checkout(securityUtils.getCurrentUser(), request);
        return ResponseEntity.created(URI.create(ApiVersion.V2 + "/staff/invoices/" + invoice.getInvoice().getInvoiceId()))
                .body(invoice);
    }
}
