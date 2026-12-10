package com.lovetee.checkout.service;

import com.lovetee.cart.dto.CartResponse;
import com.lovetee.cart.entity.CartItem;
import com.lovetee.checkout.service.ShippingFeePolicy.ShippingQuote;
import com.lovetee.myaccount.service.MyAddressService;
import com.lovetee.cart.service.CartService;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.checkout.dto.AppliedVoucherResponse;
import com.lovetee.checkout.dto.CheckoutPreviewRequest;
import com.lovetee.checkout.dto.CheckoutPreviewResponse;
import com.lovetee.checkout.dto.ReceiverInfoResponse;
import com.lovetee.checkout.dto.RejectedVoucherResponse;
import com.lovetee.customer.entity.CustomerAddress;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.shipping.DeliveryDistanceService;
import com.lovetee.shipping.DeliveryRoute;
import com.lovetee.voucher.dto.response.AvailableVoucherResponse;
import com.lovetee.voucher.dto.response.VoucherGiftResponse;
import com.lovetee.voucher.entity.VoucherChannel;
import com.lovetee.voucher.service.VoucherApplication;
import com.lovetee.voucher.service.VoucherService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CheckoutService {

    private final CartService cartService;
    private final VoucherService voucherService;
    private final CustomerProfileRepository customerProfileRepository;
    private final ShippingFeePolicy shippingFeePolicy;
    private final MyAddressService myAddressService;
    private final DeliveryDistanceService deliveryDistanceService;

    /**
     * Shipping fee of cart lines delivered to an address of the customer's book (addressId null = not chosen yet:
     * estimate): the driving distance from the shop measured by the map service, or the province zone when the map
     * service has no answer, plus the total weight of the lines.
     */
    public ShippingQuote shippingQuote(Long customerId, Long addressId, List<CartItem> items, BigDecimal subtotal) {
        return shippingQuote(customerId, addressId, null, items, subtotal);
    }

    /**
     * Same fee, also accepting the address typed on the order (no saved address): its free text is geocoded by the map
     * service. With an addressId the structured address of the book wins (its province also feeds the zone fallback).
     */
    public ShippingQuote shippingQuote(Long customerId, Long addressId, String freeTextAddress, List<CartItem> items,
                                       BigDecimal subtotal) {
        String provinceCode = null;
        DeliveryRoute route;
        if (addressId != null) {
            CustomerAddress address = myAddressService.usableAddress(customerId, addressId.intValue());
            provinceCode = address.getProvinceCode();
            route = deliveryDistanceService.routeTo(address).orElse(null);
        } else {
            route = deliveryDistanceService.routeTo(freeTextAddress).orElse(null);
        }
        return shippingFeePolicy.quote(subtotal, provinceCode, weightOf(items), route);
    }

    /** Grams of the lines: variant weight x quantity. */
    static int weightOf(List<CartItem> items) {
        int grams = 0;
        for (CartItem item : items) {
            int unit = item.getVariant() != null && item.getVariant().getWeightG() != null ? item.getVariant().getWeightG() : 0;
            grams += unit * item.getQuantity();
        }
        return grams;
    }

    public CheckoutPreviewResponse previewCheckout(Long customerId, CheckoutPreviewRequest request) {
        CartResponse cart = cartService.getCart(customerId, request != null ? request.getCartItemIds() : null);
        if (cart.isHasUnavailableItems()) {
            throw new ConflictException("Giỏ hàng có sản phẩm đã ngừng bán hoặc vượt số lượng có thể đặt, vui lòng sửa trước khi thanh toán");
        }
        BigDecimal subtotal = cart.getSubtotalAmount() != null ? cart.getSubtotalAmount() : BigDecimal.ZERO;
        BigDecimal customizationFee = BigDecimal.ZERO;

        // Shipping fee: shared rule with invoice creation (measured distance from the shop, province zone when the map
        // service cannot answer, weight of the ticked lines; every online order pays it); a fee sent by the client is ignored
        // so the preview always matches the invoice
        ShippingQuote shipping = shippingQuote(customerId, request != null ? request.getAddressId() : null,
                request != null ? request.getReceiverFullAddress() : null,
                cartService.selectItems(customerId, request != null ? request.getCartItemIds() : null), subtotal);
        BigDecimal shippingFee = shipping.fee();

        VoucherApplication vouchers = voucherService.applyCodes(customerId.intValue(),
                request != null ? request.getVoucherCodes() : null, subtotal, shippingFee, false, VoucherChannel.ONLINE);
        List<AppliedVoucherResponse> appliedVouchers = toResponses(vouchers);
        BigDecimal discountAmount = vouchers.totalDiscount();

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
                .shippingZone(shipping.zone().getLabel())
                .shippingWeightGrams(shipping.weightGrams())
                .shippingDistanceMeters(shipping.distanceMeters())
                .shippingDurationSeconds(shipping.durationSeconds())
                .shippingSource(shipping.source())
                .freeShipping(shipping.free())
                .grandTotal(grandTotal)
                .appliedVouchers(appliedVouchers)
                .rejectedVouchers(vouchers.rejected().stream()
                        .map(rejected -> new RejectedVoucherResponse(rejected.code(), rejected.message()))
                        .toList())
                .receiver(receiver)
                .build();
    }

    /**
     * GET /checkout/vouchers: vouchers for the current cart (subtotal and shipping fee computed here, the same rules
     * as invoice creation), each with its discount or the reason it cannot be used, the best ones recommended.
     */
    public List<AvailableVoucherResponse> voucherOptions(Long customerId, java.util.Collection<Long> cartItemIds) {
        CartResponse cart = cartService.getCart(customerId, cartItemIds);
        BigDecimal subtotal = cart.getSubtotalAmount() != null ? cart.getSubtotalAmount() : BigDecimal.ZERO;
        // no address chosen yet in the picker: zone estimate with the real weight of the ticked lines
        ShippingQuote shipping = shippingQuote(customerId, null, null, cartService.selectItems(customerId, cartItemIds), subtotal);
        return voucherService.checkoutOptions(customerId.intValue(), subtotal, shipping.fee(), VoucherChannel.ONLINE);
    }

    /**
     * Applies the voucher codes of an order with the rules of the voucher module (the customer's couple is read by
     * the backend). strict (invoice creation): a refused code throws 400; otherwise refused codes are skipped.
     */
    public List<AppliedVoucherResponse> applyVouchers(Long customerId, List<String> codes, BigDecimal subtotal,
                                                      BigDecimal shippingFee, boolean strict) {
        return toResponses(voucherService.applyCodes(customerId.intValue(), codes, subtotal, shippingFee, strict,
                VoucherChannel.ONLINE));
    }

    private List<AppliedVoucherResponse> toResponses(VoucherApplication vouchers) {
        return vouchers.applied().stream()
                .map(applied -> {
                    VoucherGiftResponse gift = applied.hasGift() ? voucherService.giftOfVariant(applied.giftVariantId(),
                            applied.giftQuantity()) : null;
                    return AppliedVoucherResponse.builder()
                        .voucherId(applied.voucherId())
                        .customerVoucherId(applied.customerVoucherId())
                        .code(applied.code())
                        .discountType(applied.discountType())
                        .discountAmount(applied.discountAmount())
                        .label(applied.label())
                        .giftVariantId(applied.giftVariantId())
                        .giftQuantity(applied.giftQuantity())
                        .giftName(gift == null ? null : gift.name())
                        .giftImageUrl(gift == null ? null : gift.imageUrl())
                        .build();
                })
                .toList();
    }
}
