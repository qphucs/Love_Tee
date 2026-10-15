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
 * API v2, invoices of the shop for the store team and the admin: staff see online orders and the counter invoices of
 * their own store, the admin sees everything (and may refund). One path for both; the server applies the scope.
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
            @Size(max = 100, message = "Mã vận đơn tối đa 100 ký tự") String trackingCode) {
    }

    /**
     * keyword: invoice code, buyer / receiver name or phone, customer code (no case, no marks); customerPhone: buyer or
     * receiver phone; status, paymentStatus, channel (online | pos);
     * storeId (admin); fromDate / toDate (yyyy-MM-dd); sort: createdAt (default, desc) | grandTotal | code.
     */
    @Operation(summary = "Danh sách hoá đơn",
            description = "Một đường dẫn cho nhân viên và admin. keyword: mã đơn, tên hoặc SĐT người mua/nhận, mã khách (không phân biệt hoa thường, không dấu). status, paymentStatus, channel (online | pos), storeId (admin), fromDate, toDate; sort: createdAt | grandTotal | code. v1: GET /admin/invoices, /staff/invoices")
    @GetMapping
    public V2Page<AdminInvoiceSummaryResponse> list(@RequestParam(required = false) String keyword,
                                                    @RequestParam(required = false) String customerPhone,
                                                    @RequestParam(required = false) String status,
                                                    @RequestParam(required = false) String paymentStatus,
                                                    @RequestParam(required = false) String channel,
                                                    @RequestParam(required = false) Integer storeId,
                                                    @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
                                                    @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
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
        criteria.setStoreId(storeId);
        criteria.setFromDate(fromDate);
        criteria.setToDate(toDate);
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

    /**
     * Moves the invoice to the next status: confirming takes the stock, shipping needs carrier and tracking code,
     * cancelling (note required) puts the stock and vouchers back, refunding is admin only. 409 when not allowed now.
     */
    @Operation(summary = "Đổi trạng thái hoá đơn",
            description = "PATCH { status, note, carrierName, trackingCode }; sai bước → 409, hoàn tiền chỉ admin. v1: PUT …/{id}/status { invoiceStatus }")
    @PatchMapping("/{invoiceId}")
    public AdminInvoiceDetailResponse changeStatus(@PathVariable Long invoiceId, @Valid @RequestBody InvoicePatch patch) {
        InvoiceStatusUpdateRequest request = new InvoiceStatusUpdateRequest();
        request.setInvoiceStatus(patch.status());
        request.setNote(patch.note());
        request.setCarrierName(patch.carrierName());
        request.setTrackingCode(patch.trackingCode());
        return shopInvoiceService.changeStatus(securityUtils.getCurrentUser(), invoiceId, request);
    }
}
