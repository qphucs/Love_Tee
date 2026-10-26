package com.lovetee.checkout.dto;

import com.lovetee.product.entity.ProductVariant;
import lombok.Builder;

import java.math.BigDecimal;
import java.util.List;

/**
 * Everything the invoice module needs to create an invoice for an approved custom request.
 * Built and validated by the custom module; the invoice module only prices, saves and records it,
 * so the invoice module does not depend on custom request classes.
 */
@Builder
public record CustomRequestInvoiceDraft(
        Long customerId,
        Integer coupleId,
        Integer actorAccountId,
        String receiverName,
        String receiverPhone,
        String receiverFullAddress,
        String paymentMethod,
        BigDecimal walletAmount,
        String note,
        BigDecimal customizationFee,
        List<String> voucherCodes,
        List<Line> lines,
        String historyNote) {

    /** One shirt = one invoice line (quantity 1). */
    @Builder
    public record Line(
            ProductVariant variant,
            Long customRequestId,
            Long customRequestItemId,
            String productNameSnapshot,
            String optionSnapshot,
            BigDecimal unitPrice) {
    }
}
