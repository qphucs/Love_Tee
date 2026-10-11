package com.lovetee.v2.shop;

import com.lovetee.checkout.dto.CancelInvoiceRequest;
import com.lovetee.checkout.dto.CreateInvoiceRequest;
import com.lovetee.checkout.dto.CreateInvoiceResponse;
import com.lovetee.checkout.dto.InvoiceDetailResponse;
import com.lovetee.checkout.entity.InvoiceStatus;
import com.lovetee.checkout.service.InvoiceService;
import com.lovetee.common.response.ApiVersion;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.v2.common.SortParam;
import com.lovetee.v2.common.V2Page;
import com.lovetee.v2.common.V2Paging;
import com.lovetee.v2.common.V2Params;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;

/** API v2: online orders of the signed-in customer (an order is an invoice of channel online). */
@RestController
@RequestMapping(ApiVersion.V2 + "/me/invoices")
@RequiredArgsConstructor
public class MyInvoiceV2Controller {

    private static final List<String> STATUSES = Arrays.stream(InvoiceStatus.values()).map(InvoiceStatus::getCode).toList();

    private final InvoiceService invoiceService;
    private final SecurityUtils securityUtils;

    /** Places an order from the cart: 201 with the new invoice (status pending). */
    @PostMapping
    public ResponseEntity<CreateInvoiceResponse> create(@RequestBody(required = false) CreateInvoiceRequest request) {
        CreateInvoiceResponse invoice = invoiceService.createInvoice(securityUtils.getCurrentCustomerId(), request);
        return ResponseEntity.created(URI.create(ApiVersion.V2 + "/me/invoices/" + invoice.getInvoiceId())).body(invoice);
    }

    /** status: one invoice status (pending, confirmed...); sort: createdAt,desc (default) | createdAt,asc. */
    @GetMapping
    public V2Page<InvoiceDetailResponse> list(@RequestParam(required = false) String status,
                                              @RequestParam(required = false) String sort,
                                              @RequestParam(defaultValue = "0") int page,
                                              @RequestParam(defaultValue = "10") int size) {
        V2Paging paging = V2Paging.of(page, size);
        SortParam order = SortParam.parse(sort, "createdAt,desc", List.of("createdAt"));
        String wanted = V2Params.oneOf("status", status, STATUSES);
        Comparator<InvoiceDetailResponse> byDate = Comparator.comparing(InvoiceDetailResponse::getCreatedAt,
                        Comparator.nullsLast(Comparator.<LocalDateTime>naturalOrder()))
                .thenComparing(InvoiceDetailResponse::getInvoiceId);
        List<InvoiceDetailResponse> mine = invoiceService.getMyInvoices(securityUtils.getCurrentCustomerId()).stream()
                .filter(invoice -> wanted == null || wanted.equals(invoice.getInvoiceStatus()))
                .sorted(order.descending() ? byDate.reversed() : byDate)
                .toList();
        return V2Page.slice(mine, paging);
    }

    @GetMapping("/{invoiceId}")
    public InvoiceDetailResponse get(@PathVariable Long invoiceId) {
        return invoiceService.getMyInvoice(securityUtils.getCurrentCustomerId(), invoiceId);
    }

    /** Only while pending or confirmed (409 otherwise): stock and vouchers go back, the history keeps the reason. */
    @PostMapping("/{invoiceId}/actions/cancel")
    public InvoiceDetailResponse cancel(@PathVariable Long invoiceId, @RequestBody(required = false) CancelInvoiceRequest request) {
        return invoiceService.cancelMyInvoice(securityUtils.getCurrentCustomerId(), securityUtils.getCurrentAccountId(),
                invoiceId, request);
    }
}
