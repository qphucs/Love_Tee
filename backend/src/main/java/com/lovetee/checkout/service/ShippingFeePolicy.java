package com.lovetee.checkout.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;

/**
 * Online shipping fee shared by the cart checkout and custom request invoices:
 * a flat fee, free when the goods subtotal reaches the threshold (lovetee.custom.shipping.*).
 */
@Component
public class ShippingFeePolicy {

    private final BigDecimal flatFee;
    private final BigDecimal freeThreshold;

    public ShippingFeePolicy(
            @Value("${lovetee.custom.shipping.flat-fee:30000}") BigDecimal flatFee,
            @Value("${lovetee.custom.shipping.free-threshold:499000}") BigDecimal freeThreshold) {
        this.flatFee = flatFee;
        this.freeThreshold = freeThreshold;
    }

    public BigDecimal calculate(BigDecimal goodsSubtotal) {
        boolean free = goodsSubtotal != null
                && goodsSubtotal.compareTo(BigDecimal.ZERO) > 0
                && goodsSubtotal.compareTo(freeThreshold) >= 0;
        return free ? BigDecimal.ZERO : flatFee;
    }
}
