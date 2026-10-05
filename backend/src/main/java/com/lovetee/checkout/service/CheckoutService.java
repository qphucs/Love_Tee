package com.lovetee.checkout.service;

import com.lovetee.cart.dto.CartResponse;
import com.lovetee.cart.service.CartService;
import com.lovetee.checkout.dto.AppliedVoucherResponse;
import com.lovetee.checkout.dto.CheckoutPreviewRequest;
import com.lovetee.checkout.dto.CheckoutPreviewResponse;
import com.lovetee.checkout.dto.ReceiverInfoResponse;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.voucher.dto.VoucherDTO.VoucherValidateRequest;
import com.lovetee.voucher.dto.VoucherDTO.VoucherValidateResponse;
import com.lovetee.voucher.service.VoucherService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CheckoutService {

    private final CartService cartService;
    private final VoucherService voucherService;
    private final CustomerProfileRepository customerProfileRepository;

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

        List<AppliedVoucherResponse> appliedVouchers = applyVouchers(
                customerId,
                request != null ? request.getVoucherCodes() : null,
                request != null ? request.getCoupleId() : null,
                subtotal, shippingFee, false);
        BigDecimal discountAmount = appliedVouchers.stream()
                .map(AppliedVoucherResponse::getDiscountAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal grandTotal = subtotal.add(customizationFee).add(shippingFee).subtract(discountAmount);
        if (grandTotal.compareTo(BigDecimal.ZERO) < 0) {
            grandTotal = BigDecimal.ZERO;
        }

        // Suggested receiver: the customer's own profile (there is no saved address book yet).
        CustomerProfile profile = customerProfileRepository.findById(customerId).orElse(null);
        ReceiverInfoResponse receiver = ReceiverInfoResponse.builder()
                .receiverName(profile != null ? profile.getFullName() : null)
                .receiverPhone(profile != null ? profile.getPhone() : null)
                .receiverFullAddress(null)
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

    /**
     * Validates voucher codes through {@link VoucherService}. Only one percent/fixed voucher is allowed.
     * In strict mode (invoice creation) an invalid code or policy violation throws; otherwise it is skipped.
     */
    public List<AppliedVoucherResponse> applyVouchers(Long customerId, List<String> codes, Integer coupleId,
                                                      BigDecimal subtotal, BigDecimal shippingFee, boolean strict) {
        List<AppliedVoucherResponse> applied = new ArrayList<>();
        if (codes == null) return applied;

        boolean hasPercentOrFixed = false;
        for (String code : codes) {
            if (code == null || code.trim().isEmpty()) continue;
            String normalized = code.trim();

            VoucherValidateRequest valReq = new VoucherValidateRequest();
            valReq.setCode(normalized);
            valReq.setSubtotalAmount(subtotal);
            valReq.setShippingFee(shippingFee);
            valReq.setCoupleId(coupleId);

            VoucherValidateResponse valRes = voucherService.validateVoucher(valReq, customerId.intValue());
            if (!Boolean.TRUE.equals(valRes.getValid())) {
                if (strict) throw new BadRequestException("Voucher " + normalized + " không hợp lệ: " + valRes.getMessage());
                continue;
            }

            if ("percent".equals(valRes.getDiscountType()) || "fixed".equals(valRes.getDiscountType())) {
                if (hasPercentOrFixed) {
                    if (strict) throw new BadRequestException("Chỉ được áp dụng một voucher giảm theo % hoặc số tiền cố định");
                    continue;
                }
                hasPercentOrFixed = true;
            }

            applied.add(AppliedVoucherResponse.builder()
                    .voucherId(valRes.getVoucherId())
                    .customerVoucherId(valRes.getCustomerVoucherId())
                    .code(valRes.getCode())
                    .discountAmount(valRes.getDiscountAmount())
                    .build());
        }
        return applied;
    }
}
