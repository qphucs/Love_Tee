package com.lovetee.v2.store;

import com.lovetee.checkout.dto.AdminInvoiceDetailResponse;
import com.lovetee.common.response.ApiVersion;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.pos.dto.PosDtos.*;
import com.lovetee.pos.service.PosService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.util.List;

/** API v2, selling at the counter (staff and admin). The store is always the seller's store, never sent by the client. */
@RestController
@RequestMapping(ApiVersion.V2 + "/pos")
@RequiredArgsConstructor
public class PosV2Controller {

    private final PosService posService;
    private final SecurityUtils securityUtils;

    /** The open shift of the signed-in seller; 204 when there is none. */
    @GetMapping("/shifts/current")
    public ResponseEntity<ShiftView> currentShift() {
        ShiftView shift = posService.currentShift(securityUtils.getCurrentUser());
        return shift == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(shift);
    }

    /** Opens a shift with the cash in the drawer: 201 (409 when one is already open). */
    @PostMapping("/shifts")
    public ResponseEntity<ShiftView> openShift(@Valid @RequestBody OpenShiftRequest request) {
        ShiftView shift = posService.openShift(securityUtils.getCurrentUser(), request);
        return ResponseEntity.created(URI.create(ApiVersion.V2 + "/pos/shifts/current")).body(shift);
    }

    /** Counted cash and note; the expected cash and the difference are computed by the server. */
    @PostMapping("/shifts/{shiftId}/actions/close")
    public ShiftView closeShift(@PathVariable Integer shiftId, @Valid @RequestBody CloseShiftRequest request) {
        return posService.closeShift(securityUtils.getCurrentUser(), shiftId, request);
    }

    /** keyword: product name, SKU or barcode; products for sale with the stock of the store. */
    @GetMapping("/products")
    public List<PosProduct> products(@RequestParam(required = false) String keyword) {
        return posService.products(securityUtils.getCurrentUser(), keyword);
    }

    /** Exact SKU or barcode (scanner + Enter); 404 when nothing matches. */
    @GetMapping("/variants/by-code/{code}")
    public PosVariant variantByCode(@PathVariable String code) {
        return posService.lookup(securityUtils.getCurrentUser(), code);
    }

    /** Totals of the counter cart: prices and vouchers computed by the server, nothing saved. */
    @PostMapping("/quote")
    public Quote quote(@Valid @RequestBody OrderRequest request) {
        return posService.quote(securityUtils.getCurrentUser(), request);
    }

    /** Pays the counter cart: 201 with the invoice detail (receipt), stock of the store taken in the same transaction. */
    @PostMapping("/invoices")
    public ResponseEntity<AdminInvoiceDetailResponse> checkout(@Valid @RequestBody OrderRequest request) {
        AdminInvoiceDetailResponse invoice = posService.checkout(securityUtils.getCurrentUser(), request);
        return ResponseEntity.created(URI.create(ApiVersion.V2 + "/staff/invoices/" + invoice.getInvoice().getInvoiceId()))
                .body(invoice);
    }
}
