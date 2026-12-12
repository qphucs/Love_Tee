package com.lovetee.v2.store;

import com.lovetee.checkout.dto.AdminInvoiceDetailResponse;
import com.lovetee.checkout.dto.AdminInvoiceSearchCriteria;
import com.lovetee.checkout.dto.AdminInvoiceSummaryResponse;
import com.lovetee.checkout.dto.InvoiceStatusUpdateRequest;
import com.lovetee.checkout.entity.InvoiceStatus;
import com.lovetee.checkout.service.ShopInvoiceService;
import com.lovetee.common.response.ApiVersion;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.v2.common.V2Page;
import com.lovetee.v2.common.V2Paging;
import com.lovetee.v2.common.V2Params;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/**
 * API v2, invoices of the shop for the staff and the admin: both see every online order and counter invoice; only the
 * admin may refund. One path for both.
 */
@Tag(name = ApiDocGroups.INVOICE, description = ApiDocGroups.INVOICE_DESC)
@RestController
@RequestMapping(ApiVersion.V2 + "/staff/invoices")
@RequiredArgsConstructor
public class StoreInvoiceV2Controller {

    private static final List<String> STATUSES = Arrays.stream(InvoiceStatus.values()).map(InvoiceStatus::getCode).toList();

    private final ShopInvoiceService shopInvoiceService;
    private final SecurityUtils securityUtils;

    /** Body of PATCH: the next status (one of allowedNextStatuses of the detail) and its data. */
    public record InvoicePatch(
            @NotBlank(message = "Vui lòng chọn trạng thái mới") String status,
            @Size(max = 1000, message = "Ghi chú tối đa 1000 ký tự") String note,
            @Size(max = 100, message = "Đơn vị vận chuyển tối đa 100 ký tự") String carrierName,
            @Size(max = 100, message = "Mã vận đơn tối đa 100 ký tự") String trackingCode,
            // refund (admin): wallet = "Hoàn vào ví", bank_transfer = "Chuyển khoản" to a verified account of the customer
            String refundMethod,
            Integer refundBankAccountId,
            @Size(max = 100, message = "Mã giao dịch hoàn tiền tối đa 100 ký tự") String refundTransferReference) {
    }

    /**
     * keyword: invoice code, buyer / receiver name or phone, customer code (no case, no marks); customerPhone: buyer or
     * receiver phone; status, paymentStatus, channel (online | pos);
     * fromDate / toDate (yyyy-MM-dd) on the order date, or on the completion date with dateBy=completed;
     * sort: createdAt (default, desc) | grandTotal | code.
     */
    @Operation(summary = "Danh sách hoá đơn",
            description = "Một đường dẫn cho nhân viên và admin. keyword: mã đơn, tên hoặc SĐT người mua/nhận, mã khách (không phân biệt hoa thường, không dấu). status, paymentStatus, channel (online | pos), fromDate, toDate; dateBy: created (mặc định, ngày đặt) | completed (ngày hoàn thành = ngày ghi nhận doanh thu); sort: createdAt | grandTotal | code. v1: GET /admin/invoices, /staff/invoices")
    @GetMapping
    public V2Page<AdminInvoiceSummaryResponse> list(@RequestParam(required = false) String keyword,
                                                    @RequestParam(required = false) String customerPhone,
                                                    @RequestParam(required = false) String status,
                                                    @RequestParam(required = false) String paymentStatus,
                                                    @RequestParam(required = false) String channel,
                                                    @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
                                                    @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
                                                    @RequestParam(required = false) String dateBy,
                                                    @RequestParam(required = false) String sort,
                                                    @RequestParam(defaultValue = "0") int page,
                                                    @RequestParam(defaultValue = "20") int size) {
        V2Paging paging = V2Paging.of(page, size);
        AdminInvoiceSearchCriteria criteria = new AdminInvoiceSearchCriteria();
        criteria.setKeyword(keyword);
        criteria.setCustomerPhone(customerPhone);
        criteria.setInvoiceStatus(V2Params.oneOf("status", status, STATUSES));
        criteria.setPaymentStatus(V2Params.oneOf("paymentStatus", paymentStatus, List.of("unpaid", "partial", "paid", "refunded")));
        criteria.setInvoiceChannel(V2Params.oneOf("channel", channel, List.of("online", "pos")));
        criteria.setFromDate(fromDate);
        criteria.setToDate(toDate);
        criteria.setDateBy(V2Params.oneOf("dateBy", dateBy, List.of("created", "completed")));
        String order = V2Params.sort(sort, List.of("createdAt", "grandTotal", "code"));
        return V2Page.of(shopInvoiceService.search(securityUtils.getCurrentUser(), criteria, paging.page(), paging.size(), order));
    }

    /** Lines, vouchers, payments, history and the statuses it may move to now. */
    @Operation(summary = "Chi tiết hoá đơn",
            description = "Ngoài phạm vi → 404. v1: GET /admin|staff/invoices/{id}")
    @GetMapping("/{invoiceId}")
    public AdminInvoiceDetailResponse get(@PathVariable Long invoiceId) {
        return shopInvoiceService.getInvoice(securityUtils.getCurrentUser(), invoiceId);
    }

    /** Body of the payment confirmation: the bank's reference of the transfer received. */
    public record PaymentConfirmation(
            @NotBlank(message = "Vui lòng nhập mã giao dịch ngân hàng") @Size(max = 100, message = "Mã giao dịch tối đa 100 ký tự") String transferReference,
            @jakarta.validation.constraints.NotNull(message = "Vui lòng nhập số tiền thực nhận")
            @jakarta.validation.constraints.Positive(message = "Số tiền thực nhận phải lớn hơn 0") java.math.BigDecimal receivedAmount) {
    }

    /** The shop received the bank transfer an online order waits for. */
    @Operation(summary = "Xác nhận đã nhận chuyển khoản",
            description = "POST { transferReference, receivedAmount }: mã giao dịch và số tiền thực nhận trên sao kê (phải bằng số tiền đơn đang chờ, lệch → 400). Khoản chờ thành công, đơn thành đã thanh toán và giữ hàng không giới hạn thời gian; mã đã dùng → 400, không còn khoản chờ hoặc đơn đã huỷ → 409. Đơn chờ chuyển khoản chỉ xác nhận được sau bước này. v1: PUT …/{id}/payment/confirm")
    @PostMapping("/{invoiceId}/payment-confirmation")
    public AdminInvoiceDetailResponse confirmPayment(@PathVariable Long invoiceId, @Valid @RequestBody PaymentConfirmation body) {
        return shopInvoiceService.confirmPayment(securityUtils.getCurrentUser(), invoiceId, body.transferReference(), body.receivedAmount());
    }

    /**
     * Moves the invoice to the next status: confirming takes the stock, shipping needs carrier and tracking code,
     * cancelling (note required) puts the stock and vouchers back, refunding is admin only. 409 when not allowed now.
     */
    @Operation(summary = "Đổi trạng thái hoá đơn",
            description = "PATCH { status, note, carrierName (mã hoặc tên trong shippingCarriers; mã vận đơn tự sinh), refundMethod, refundBankAccountId, refundTransferReference }; sai bước → 409, hoàn tiền chỉ admin (refundMethod wallet = hoàn vào Ví LoveTee, bank_transfer = chuyển khoản tới tài khoản đã xác minh của khách kèm mã giao dịch; phần khách trả bằng ví luôn về ví). v1: PUT …/{id}/status { invoiceStatus }")
    @PatchMapping("/{invoiceId}")
    public AdminInvoiceDetailResponse changeStatus(@PathVariable Long invoiceId, @Valid @RequestBody InvoicePatch patch) {
        InvoiceStatusUpdateRequest request = new InvoiceStatusUpdateRequest();
        request.setInvoiceStatus(patch.status());
        request.setNote(patch.note());
        request.setCarrierName(patch.carrierName());
        request.setTrackingCode(patch.trackingCode());
        request.setRefundMethod(patch.refundMethod());
        request.setRefundBankAccountId(patch.refundBankAccountId());
        request.setRefundTransferReference(patch.refundTransferReference());
        return shopInvoiceService.changeStatus(securityUtils.getCurrentUser(), invoiceId, request);
    }
}
