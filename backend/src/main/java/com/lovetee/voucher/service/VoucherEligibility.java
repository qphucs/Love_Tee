package com.lovetee.voucher.service;

import com.lovetee.common.util.MoneyFormat;
import com.lovetee.voucher.entity.CustomerVoucher;
import com.lovetee.voucher.entity.CustomerVoucherStatus;
import com.lovetee.voucher.entity.Voucher;
import com.lovetee.voucher.entity.VoucherChannel;
import com.lovetee.voucher.entity.VoucherDiscountType;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.Optional;

/**
 * Pure voucher rules (no database): whether a customer may use a voucher for an order and how much it takes off.
 * Checked in order: exists, active and in its date range, usage limit, channel of the order, first order only,
 * minimum order value, a shipping fee to cover (free-shipping vouchers), the gift in stock (gift vouchers), ownership
 * (an issued voucher of the customer or of the customer's active couple, otherwise a public code used at most once),
 * couple-only (public codes only: an issued voucher stays usable by the member who claimed it after a break-up).
 */
public final class VoucherEligibility {

    /** Why a voucher cannot be used; OK when it can. */
    public enum Reason {
        OK, NOT_FOUND, INACTIVE, NOT_STARTED, ENDED, USAGE_LIMIT, WRONG_CHANNEL, NOT_FIRST_ORDER, MIN_VALUE,
        NO_SHIPPING_FEE, GIFT_OUT_OF_STOCK, OWN_EXPIRED, NOT_OWNED, USED_BEFORE, COUPLE_ONLY;

        /** The voucher is usable but this order does not meet a condition (shown dimmed in the voucher picker). */
        public boolean isOrderCondition() {
            return this == MIN_VALUE || this == NO_SHIPPING_FEE || this == COUPLE_ONLY || this == GIFT_OUT_OF_STOCK;
        }

        /** The voucher (or the customer's copy of it) is past its date. */
        public boolean isExpired() {
            return this == ENDED || this == OWN_EXPIRED;
        }
    }

    /**
     * owned: records of this voucher owned by the customer or shared with the customer's active couple (any status).
     * activeCoupleId: the customer's active couple or null; coupleHasPartner: that couple has two members.
     */
    public record Input(Voucher voucher, LocalDateTime now, BigDecimal subtotal, BigDecimal shippingFee,
                        Integer customerId, Integer activeCoupleId, boolean coupleHasPartner,
                        List<CustomerVoucher> owned, Order order) {

        /** Without the order context (channel, first order and gift stock not checked). */
        public Input(Voucher voucher, LocalDateTime now, BigDecimal subtotal, BigDecimal shippingFee,
                     Integer customerId, Integer activeCoupleId, boolean coupleHasPartner, List<CustomerVoucher> owned) {
            this(voucher, now, subtotal, shippingFee, customerId, activeCoupleId, coupleHasPartner, owned, Order.ANY);
        }
    }

    /**
     * The order a voucher is checked for. channel: online | pos (null = not checked); hasPriorInvoice: the customer
     * already has an invoice that is not cancelled / refunded; giftAvailable: units of the voucher's gift that can still
     * be promised (null = not checked).
     */
    public record Order(VoucherChannel channel, boolean hasPriorInvoice, Integer giftAvailable) {
        public static final Order ANY = new Order(null, false, null);
    }

    /** customerVoucher: the issued record that would be used (null for a public code never issued to the customer). */
    public record Result(Reason reason, String message, CustomerVoucher customerVoucher, BigDecimal discountAmount) {

        public boolean valid() {
            return reason == Reason.OK;
        }
    }

    private VoucherEligibility() {
    }

    public static Result evaluate(Input in) {
        Voucher voucher = in.voucher();
        if (voucher == null) {
            return fail(Reason.NOT_FOUND, "Mã voucher không tồn tại");
        }
        LocalDateTime now = in.now();
        if (!Boolean.TRUE.equals(voucher.getIsActive())) {
            return fail(Reason.INACTIVE, "Voucher đã ngừng áp dụng");
        }
        if (voucher.getStartDate() != null && now.isBefore(voucher.getStartDate())) {
            return fail(Reason.NOT_STARTED, "Voucher chưa đến thời gian áp dụng");
        }
        if (voucher.getEndDate() != null && now.isAfter(voucher.getEndDate())) {
            return fail(Reason.ENDED, "Voucher đã hết hạn");
        }
        int limit = voucher.getUsageLimit() == null ? 0 : voucher.getUsageLimit();
        int used = voucher.getUsedCount() == null ? 0 : voucher.getUsedCount();
        if (limit > 0 && used >= limit) {
            return fail(Reason.USAGE_LIMIT, "Voucher đã hết lượt sử dụng");
        }
        Order order = in.order() == null ? Order.ANY : in.order();
        if (order.channel() != null && !voucher.channelEnum().allows(order.channel())) {
            return fail(Reason.WRONG_CHANNEL, voucher.channelEnum() == VoucherChannel.POS
                    ? "Voucher chỉ dùng khi mua tại cửa hàng" : "Voucher chỉ dùng khi mua online");
        }
        if (Boolean.TRUE.equals(voucher.getFirstOrderOnly()) && order.hasPriorInvoice()) {
            return fail(Reason.NOT_FIRST_ORDER, "Voucher chỉ dành cho đơn hàng đầu tiên");
        }
        BigDecimal min = voucher.getMinInvoiceValue() == null ? BigDecimal.ZERO : voucher.getMinInvoiceValue();
        BigDecimal subtotal = in.subtotal() == null ? BigDecimal.ZERO : in.subtotal();
        if (subtotal.compareTo(min) < 0) {
            return fail(Reason.MIN_VALUE, "Đơn từ " + MoneyFormat.vnd(min));
        }
        // a free-shipping voucher on an order that already ships free would be used up for nothing
        if (voucher.discountTypeEnum() == VoucherDiscountType.FREE_SHIPPING
                && (in.shippingFee() == null || in.shippingFee().signum() <= 0)) {
            return fail(Reason.NO_SHIPPING_FEE, "Đơn đã được miễn phí vận chuyển");
        }
        if (voucher.discountTypeEnum() == VoucherDiscountType.GIFT && order.giftAvailable() != null
                && order.giftAvailable() < (voucher.getGiftQuantity() == null ? 1 : voucher.getGiftQuantity())) {
            return fail(Reason.GIFT_OUT_OF_STOCK, "Quà tặng đã hết");
        }

        List<CustomerVoucher> owned = in.owned() == null ? List.of() : in.owned();
        Optional<CustomerVoucher> usable = owned.stream()
                .filter(cv -> CustomerVoucherStatus.AVAILABLE.is(cv.getStatus()))
                .filter(cv -> cv.getExpiresAt() == null || cv.getExpiresAt().isAfter(now))
                .filter(cv -> Objects.equals(cv.getCustomerId(), in.customerId())
                        || (in.activeCoupleId() != null && Objects.equals(cv.getCoupleId(), in.activeCoupleId())))
                .min(Comparator.comparing(CustomerVoucher::getExpiresAt,
                        Comparator.nullsLast(Comparator.naturalOrder())));
        CustomerVoucher customerVoucher = usable.orElse(null);
        if (customerVoucher == null) {
            if (Boolean.TRUE.equals(voucher.getIsPublic())) {
                boolean usedBefore = owned.stream().anyMatch(cv -> CustomerVoucherStatus.USED.is(cv.getStatus())
                        && Objects.equals(cv.getCustomerId(), in.customerId()));
                if (usedBefore) {
                    return fail(Reason.USED_BEFORE, "Bạn đã dùng mã này rồi (mỗi khách chỉ dùng một lần)");
                }
            } else {
                if (owned.stream().anyMatch(cv -> CustomerVoucherStatus.USED.is(cv.getStatus()))) {
                    return fail(Reason.USED_BEFORE, "Voucher này đã được sử dụng");
                }
                boolean ownExpired = owned.stream().anyMatch(cv -> CustomerVoucherStatus.EXPIRED.is(cv.getStatus())
                        || (CustomerVoucherStatus.AVAILABLE.is(cv.getStatus()) && cv.getExpiresAt() != null
                            && !cv.getExpiresAt().isAfter(now)));
                return ownExpired
                        ? fail(Reason.OWN_EXPIRED, "Đã hết hạn")
                        : fail(Reason.NOT_OWNED, "Bạn không sở hữu voucher này");
            }
        }

        if (customerVoucher == null && Boolean.TRUE.equals(voucher.getIsCoupleOnly())
                && (in.activeCoupleId() == null || !in.coupleHasPartner())) {
            return fail(Reason.COUPLE_ONLY, "Voucher chỉ dành cho cặp đôi đã ghép đôi trên LoveTee");
        }

        BigDecimal discount = VoucherDiscountCalculator.discount(voucher, subtotal, in.shippingFee());
        return new Result(Reason.OK, "Voucher hợp lệ", customerVoucher, discount);
    }

    private static Result fail(Reason reason, String message) {
        return new Result(reason, message, null, BigDecimal.ZERO);
    }
}
