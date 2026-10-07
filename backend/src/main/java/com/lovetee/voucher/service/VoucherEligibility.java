package com.lovetee.voucher.service;

import com.lovetee.common.util.MoneyFormat;
import com.lovetee.voucher.entity.CustomerVoucher;
import com.lovetee.voucher.entity.CustomerVoucherStatus;
import com.lovetee.voucher.entity.Voucher;
import com.lovetee.voucher.entity.VoucherDiscountType;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.Optional;

/**
 * Pure voucher rules (no database): whether a customer may use a voucher for an order and how much it takes off.
 * Checked in order: exists, active and in its date range, usage limit, minimum order value, a shipping fee to
 * cover (free-shipping vouchers), ownership
 * (an issued voucher of the customer or of the customer's couple, otherwise a public code used at most once),
 * couple-only.
 */
public final class VoucherEligibility {

    /** Why a voucher cannot be used; OK when it can. */
    public enum Reason {
        OK, NOT_FOUND, INACTIVE, NOT_STARTED, ENDED, USAGE_LIMIT, MIN_VALUE, NO_SHIPPING_FEE, OWN_EXPIRED, NOT_OWNED,
        USED_BEFORE, COUPLE_ONLY, OTHER_COUPLE;

        /** The voucher is usable but this order does not meet a condition (shown dimmed in the voucher picker). */
        public boolean isOrderCondition() {
            return this == MIN_VALUE || this == NO_SHIPPING_FEE || this == COUPLE_ONLY;
        }
    }

    /**
     * owned: records of this voucher owned by the customer or shared with the customer's active couple (any status).
     * activeCoupleId: the customer's active couple or null; coupleHasPartner: that couple has two members.
     */
    public record Input(Voucher voucher, LocalDateTime now, BigDecimal subtotal, BigDecimal shippingFee,
                        Integer customerId, Integer activeCoupleId, boolean coupleHasPartner,
                        List<CustomerVoucher> owned) {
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
        BigDecimal min = voucher.getMinInvoiceValue() == null ? BigDecimal.ZERO : voucher.getMinInvoiceValue();
        BigDecimal subtotal = in.subtotal() == null ? BigDecimal.ZERO : in.subtotal();
        if (subtotal.compareTo(min) < 0) {
            return fail(Reason.MIN_VALUE, "Chưa đạt giá trị tối thiểu " + MoneyFormat.vnd(min) + " để dùng voucher này");
        }
        // a free-shipping voucher on an order that already ships free would be used up for nothing
        if (voucher.discountTypeEnum() == VoucherDiscountType.FREE_SHIPPING
                && (in.shippingFee() == null || in.shippingFee().signum() <= 0)) {
            return fail(Reason.NO_SHIPPING_FEE, "Đơn hàng đã được miễn phí vận chuyển");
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
                        ? fail(Reason.OWN_EXPIRED, "Voucher của bạn đã hết hạn")
                        : fail(Reason.NOT_OWNED, "Bạn không sở hữu voucher này");
            }
        }

        if (Boolean.TRUE.equals(voucher.getIsCoupleOnly())) {
            if (in.activeCoupleId() == null || !in.coupleHasPartner()) {
                return fail(Reason.COUPLE_ONLY, "Voucher chỉ dành cho cặp đôi đã ghép đôi trên LoveTee");
            }
            if (customerVoucher != null && customerVoucher.getCoupleId() != null
                    && !customerVoucher.getCoupleId().equals(in.activeCoupleId())) {
                return fail(Reason.OTHER_COUPLE, "Voucher không thuộc cặp đôi hiện tại của bạn");
            }
        }

        BigDecimal discount = VoucherDiscountCalculator.discount(voucher, subtotal, in.shippingFee());
        return new Result(Reason.OK, "Voucher hợp lệ", customerVoucher, discount);
    }

    private static Result fail(Reason reason, String message) {
        return new Result(reason, message, null, BigDecimal.ZERO);
    }
}
