package com.lovetee.voucher.service;

import com.lovetee.voucher.entity.CustomerVoucher;
import com.lovetee.voucher.entity.Voucher;
import com.lovetee.voucher.service.VoucherEligibility.Input;
import com.lovetee.voucher.service.VoucherEligibility.Reason;
import com.lovetee.voucher.service.VoucherEligibility.Result;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** Rules of POST /vouchers/validate, checked in the order of the specification. */
class VoucherEligibilityTest {

    private static final LocalDateTime NOW = LocalDateTime.of(2026, 10, 7, 12, 0);
    private static final int ME = 10;
    private static final int PARTNER = 11;
    private static final int COUPLE = 5;

    private static Voucher voucher(boolean isPublic, boolean coupleOnly) {
        Voucher voucher = new Voucher();
        voucher.setVoucherId(1);
        voucher.setCode("LOVE365");
        voucher.setDiscountType("percent");
        voucher.setDiscountValue(BigDecimal.TEN);
        voucher.setMaxDiscountAmount(BigDecimal.valueOf(100_000));
        voucher.setMinInvoiceValue(BigDecimal.valueOf(300_000));
        voucher.setUsageLimit(0);
        voucher.setUsedCount(0);
        voucher.setIsActive(true);
        voucher.setIsPublic(isPublic);
        voucher.setIsCoupleOnly(coupleOnly);
        voucher.setStartDate(NOW.minusDays(10));
        voucher.setEndDate(NOW.plusDays(100));
        return voucher;
    }

    private static CustomerVoucher record(int id, int customerId, Integer coupleId, String status, LocalDateTime expiresAt) {
        CustomerVoucher record = new CustomerVoucher();
        record.setCustomerVoucherId(id);
        record.setCustomerId(customerId);
        record.setCoupleId(coupleId);
        record.setStatus(status);
        record.setAssignedAt(NOW.minusDays(1));
        record.setExpiresAt(expiresAt);
        return record;
    }

    private static Result check(Voucher voucher, long subtotal, Integer coupleId, boolean hasPartner, CustomerVoucher... owned) {
        return VoucherEligibility.evaluate(new Input(voucher, NOW, BigDecimal.valueOf(subtotal), BigDecimal.valueOf(30_000),
                ME, coupleId, hasPartner, List.of(owned)));
    }

    @Test
    void unknownCode() {
        assertThat(check(null, 600_000, null, false).reason()).isEqualTo(Reason.NOT_FOUND);
    }

    @Test
    void inactiveNotStartedEndedAndUsedUp() {
        Voucher off = voucher(true, false);
        off.setIsActive(false);
        assertThat(check(off, 600_000, null, false).reason()).isEqualTo(Reason.INACTIVE);

        Voucher later = voucher(true, false);
        later.setStartDate(NOW.plusDays(1));
        assertThat(check(later, 600_000, null, false).reason()).isEqualTo(Reason.NOT_STARTED);

        Voucher over = voucher(true, false);
        over.setEndDate(NOW.minusMinutes(1));
        assertThat(check(over, 600_000, null, false).reason()).isEqualTo(Reason.ENDED);

        Voucher usedUp = voucher(true, false);
        usedUp.setUsageLimit(100);
        usedUp.setUsedCount(100);
        assertThat(check(usedUp, 600_000, null, false).reason()).isEqualTo(Reason.USAGE_LIMIT);
    }

    @Test
    void minimumOrderValue() {
        Result result = check(voucher(true, false), 200_000, null, false);
        assertThat(result.reason()).isEqualTo(Reason.MIN_VALUE);
        assertThat(result.message()).isEqualTo("Đơn từ 300.000 ₫");
    }

    @Test
    void freeShippingVoucherIsNotSpentOnAnOrderThatShipsFree() {
        Voucher freeShip = voucher(true, false);
        freeShip.setDiscountType("free_shipping");
        freeShip.setDiscountValue(BigDecimal.valueOf(30_000));
        freeShip.setMaxDiscountAmount(BigDecimal.valueOf(30_000));
        Result noFee = VoucherEligibility.evaluate(new Input(freeShip, NOW, BigDecimal.valueOf(600_000), BigDecimal.ZERO,
                ME, null, false, List.of()));
        assertThat(noFee.reason()).isEqualTo(Reason.NO_SHIPPING_FEE);
        assertThat(noFee.reason().isOrderCondition()).isTrue();
        assertThat(check(freeShip, 400_000, null, false).discountAmount()).isEqualByComparingTo("30000");
    }

    @Test
    void publicCodeCanBeUsedOncePerCustomer() {
        Result first = check(voucher(true, false), 600_000, null, false);
        assertThat(first.valid()).isTrue();
        assertThat(first.customerVoucher()).isNull();
        assertThat(first.discountAmount()).isEqualByComparingTo("60000");

        Result again = check(voucher(true, false), 600_000, null, false, record(7, ME, null, "used", null));
        assertThat(again.reason()).isEqualTo(Reason.USED_BEFORE);
        assertThat(again.message()).contains("đã dùng");
    }

    @Test
    void publicCodeCancelledAfterAnInvoiceCancellationCanBeUsedAgain() {
        assertThat(check(voucher(true, false), 600_000, null, false, record(7, ME, null, "cancelled", null)).valid()).isTrue();
    }

    @Test
    void privateVoucherNeedsAnIssuedRecord() {
        assertThat(check(voucher(false, false), 600_000, null, false).reason()).isEqualTo(Reason.NOT_OWNED);
        assertThat(check(voucher(false, false), 600_000, null, false,
                record(7, ME, null, "available", NOW.minusHours(1))).reason()).isEqualTo(Reason.OWN_EXPIRED);
        assertThat(check(voucher(false, false), 600_000, null, false,
                record(7, ME, null, "used", NOW.plusDays(5))).reason()).isEqualTo(Reason.USED_BEFORE);
    }

    @Test
    void partnerUsesTheCoupleVoucherClaimedByTheOwner() {
        CustomerVoucher ownersVoucher = record(7, PARTNER, COUPLE, "available", NOW.plusDays(30));
        Result result = check(voucher(false, true), 600_000, COUPLE, true, ownersVoucher);
        assertThat(result.valid()).isTrue();
        assertThat(result.customerVoucher()).isSameAs(ownersVoucher);
        assertThat(result.discountAmount()).isEqualByComparingTo("60000");
    }

    @Test
    void coupleOnlyNeedsAnActiveCoupleWithTwoPeople() {
        Voucher coupleOnly = voucher(true, true);
        assertThat(check(coupleOnly, 600_000, null, false).reason()).isEqualTo(Reason.COUPLE_ONLY);
        assertThat(check(coupleOnly, 600_000, COUPLE, false).reason()).isEqualTo(Reason.COUPLE_ONLY);
        assertThat(check(coupleOnly, 600_000, COUPLE, true).valid()).isTrue();
    }

    @Test
    void theClaimerKeepsACoupleVoucherAfterTheBreakUp() {
        // claimed by me in couple 99, which has ended; I am now single or in another couple
        CustomerVoucher claimedByMe = record(7, ME, 99, "available", NOW.plusDays(30));
        assertThat(check(voucher(false, true), 600_000, null, false, claimedByMe).valid()).isTrue();
        assertThat(check(voucher(false, true), 600_000, COUPLE, true, claimedByMe).valid()).isTrue();
    }

    @Test
    void theOtherMemberLosesTheCoupleVoucherAfterTheBreakUp() {
        // claimed by my former partner in couple 99: not mine and not of my active couple any more
        CustomerVoucher claimedByPartner = record(7, PARTNER, 99, "available", NOW.plusDays(30));
        assertThat(check(voucher(false, true), 600_000, null, false, claimedByPartner).reason())
                .isEqualTo(Reason.NOT_OWNED);
    }

    @Test
    void theRecordExpiringFirstIsUsed() {
        CustomerVoucher later = record(7, ME, null, "available", NOW.plusDays(20));
        CustomerVoucher sooner = record(8, ME, null, "available", NOW.plusDays(2));
        assertThat(check(voucher(false, false), 600_000, null, false, later, sooner).customerVoucher()).isSameAs(sooner);
    }

    // ------------------------------------------------------------------ channel, first order, gift stock

    private static Result checkOrder(Voucher voucher, long shipping, VoucherEligibility.Order order) {
        return VoucherEligibility.evaluate(new Input(voucher, NOW, BigDecimal.valueOf(600_000), BigDecimal.valueOf(shipping),
                ME, null, false, List.of(), order));
    }

    @Test
    void aCounterOnlyVoucherIsRefusedOnlineAndTheOtherWayRound() {
        Voucher counter = voucher(true, false);
        counter.setChannel("pos");
        Result online = checkOrder(counter, 30_000, new VoucherEligibility.Order(com.lovetee.voucher.entity.VoucherChannel.ONLINE, false, null));
        assertThat(online.reason()).isEqualTo(Reason.WRONG_CHANNEL);
        assertThat(online.message()).contains("cửa hàng");
        assertThat(checkOrder(counter, 0, new VoucherEligibility.Order(com.lovetee.voucher.entity.VoucherChannel.POS, false, null)).valid()).isTrue();

        Voucher web = voucher(true, false);
        web.setChannel("online");
        assertThat(checkOrder(web, 0, new VoucherEligibility.Order(com.lovetee.voucher.entity.VoucherChannel.POS, false, null)).reason())
                .isEqualTo(Reason.WRONG_CHANNEL);
        // no channel given (consume): not checked again
        assertThat(checkOrder(web, 0, VoucherEligibility.Order.ANY).valid()).isTrue();
    }

    @Test
    void aFirstOrderVoucherNeedsACustomerWithoutOrders() {
        Voucher welcome = voucher(true, false);
        welcome.setFirstOrderOnly(true);
        assertThat(checkOrder(welcome, 30_000, new VoucherEligibility.Order(null, true, null)).reason())
                .isEqualTo(Reason.NOT_FIRST_ORDER);
        assertThat(checkOrder(welcome, 30_000, new VoucherEligibility.Order(null, false, null)).valid()).isTrue();
    }

    @Test
    void aGiftVoucherNeedsTheGiftInStock() {
        Voucher gift = voucher(true, false);
        gift.setDiscountType("gift");
        gift.setDiscountValue(BigDecimal.ZERO);
        gift.setMaxDiscountAmount(null);
        gift.setGiftVariantId(99);
        gift.setGiftQuantity(2);
        Result out = checkOrder(gift, 30_000, new VoucherEligibility.Order(null, false, 1));
        assertThat(out.reason()).isEqualTo(Reason.GIFT_OUT_OF_STOCK);
        Result ok = checkOrder(gift, 30_000, new VoucherEligibility.Order(null, false, 2));
        assertThat(ok.valid()).isTrue();
        assertThat(ok.discountAmount()).isEqualByComparingTo("0");
    }
}
