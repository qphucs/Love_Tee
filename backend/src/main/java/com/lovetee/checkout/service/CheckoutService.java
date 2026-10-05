package com.lovetee.checkout.service;

import com.lovetee.cart.dto.CartResponse;
import com.lovetee.cart.service.CartService;
import com.lovetee.checkout.dto.AppliedVoucherResponse;
import com.lovetee.checkout.dto.CheckoutPreviewRequest;
import com.lovetee.checkout.dto.CheckoutPreviewResponse;
import com.lovetee.checkout.dto.ReceiverInfoResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CheckoutService {

    private final CartService cartService;

    public CheckoutPreviewResponse previewCheckout(Long customerId, CheckoutPreviewRequest request) {
        CartResponse cart = cartService.getCart(customerId);
        BigDecimal subtotal = cart.getSubtotalAmount() != null ? cart.getSubtotalAmount() : BigDecimal.ZERO;
        BigDecimal customizationFee = BigDecimal.ZERO;

        // Shipping fee calculation (Free ship if subtotal >= 499,000 VND)
        BigDecimal shippingFee = request != null && request.getShippingFee() != null
                ? request.getShippingFee()
                : (subtotal.compareTo(new BigDecimal("499000")) >= 0 && subtotal.compareTo(BigDecimal.ZERO) > 0
                    ? BigDecimal.ZERO
                    : new BigDecimal("30000"));

        BigDecimal discountAmount = BigDecimal.ZERO;
        List<AppliedVoucherResponse> appliedVouchers = new ArrayList<>();

        if (request != null && request.getVoucherCodes() != null) {
            for (String code : request.getVoucherCodes()) {
                if (code == null || code.trim().isEmpty()) continue;
                String normalized = code.trim().toUpperCase();

                BigDecimal voucherDiscount;
                if ("COUPLE10".equals(normalized)) {
                    voucherDiscount = subtotal.multiply(new BigDecimal("0.10")).setScale(0, RoundingMode.HALF_UP);
                } else if ("LOVE50K".equals(normalized)) {
                    voucherDiscount = new BigDecimal("50000");
                } else if ("FREESHIP".equals(normalized)) {
                    voucherDiscount = shippingFee;
                } else {
                    // Default fallback 10%
                    voucherDiscount = subtotal.multiply(new BigDecimal("0.05")).setScale(0, RoundingMode.HALF_UP);
                }

                if (voucherDiscount.compareTo(subtotal) > 0) {
                    voucherDiscount = subtotal;
                }

                discountAmount = discountAmount.add(voucherDiscount);
                appliedVouchers.add(AppliedVoucherResponse.builder()
                        .voucherId(1L)
                        .code(normalized)
                        .discountAmount(voucherDiscount)
                        .build());
            }
        }

        BigDecimal grandTotal = subtotal.add(customizationFee).add(shippingFee).subtract(discountAmount);
        if (grandTotal.compareTo(BigDecimal.ZERO) < 0) {
            grandTotal = BigDecimal.ZERO;
        }

        ReceiverInfoResponse receiver = ReceiverInfoResponse.builder()
                .receiverName("Khách hàng")
                .receiverPhone("0912345678")
                .receiverFullAddress("Việt Nam")
                .build();

        return CheckoutPreviewResponse.builder()
                .subtotalAmount(subtotal)
                .customizationFee(customizationFee)
                .discountAmount(discountAmount)
                .shippingFee(shippingFee)
                .grandTotal(grandTotal)
                .appliedVouchers(appliedVouchers)
                .receiver(receiver)
                .build();
    }
}
