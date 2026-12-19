package com.lovetee.minigame;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.product.repository.ProductVariantRepository;
import com.lovetee.security.ApiAccessRules;
import com.lovetee.voucher.entity.CustomerVoucher;
import com.lovetee.voucher.entity.Voucher;
import com.lovetee.voucher.repository.CustomerVoucherRepository;
import com.lovetee.voucher.repository.VoucherRepository;
import com.lovetee.voucher.service.VoucherEligibility;
import com.lovetee.voucher.service.VoucherGifts;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.math.BigDecimal;
import java.time.*;
import java.util.List;
import java.util.Optional;
import java.util.random.RandomGenerator;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class CardFlipServiceTest {
    private CardFlipPlayRepository plays;
    private CustomerProfileRepository customers;
    private VoucherRepository vouchers;
    private CustomerVoucherRepository wallet;
    private ProductVariantRepository variants;
    private VoucherGifts gifts;
    private CardFlipService game;
    // UTC date is Nov 29; Vietnam has already entered Nov 30.
    private static final LocalDateTime NOW = LocalDateTime.of(2026, 11, 30, 0, 30);
    private static final LocalDate TODAY = NOW.toLocalDate();

    @BeforeEach
    void setup() {
        plays = mock(CardFlipPlayRepository.class);
        customers = mock(CustomerProfileRepository.class);
        vouchers = mock(VoucherRepository.class);
        wallet = mock(CustomerVoucherRepository.class);
        variants = mock(ProductVariantRepository.class);
        gifts = mock(VoucherGifts.class);
        game = new CardFlipService(plays, customers, vouchers, wallet, variants, gifts,
                Clock.fixed(Instant.parse("2026-11-29T17:30:00Z"), ZoneOffset.UTC));
        when(customers.findForUpdate(7L)).thenReturn(Optional.of(new CustomerProfile()));
        when(plays.save(any())).thenAnswer(call -> { CardFlipPlay play = call.getArgument(0); play.setPlayId(1L); return play; });
        when(wallet.save(any())).thenAnswer(call -> call.getArgument(0));
        // no prize voucher yet: the first win creates it
        when(vouchers.findByCode(anyString())).thenReturn(Optional.empty());
        when(vouchers.saveAndFlush(any(Voucher.class))).thenAnswer(call -> call.getArgument(0));
    }

    /** Always rolls the given value (the gift pick then takes the first gift). */
    private void roll(int value) {
        game.random = new RandomGenerator() {
            @Override public long nextLong() { return 0; }
            @Override public int nextInt(int bound) { return bound == 100 ? value : 0; }
        };
    }

    private VoucherGifts.Gift gift(int variantId, int available, boolean active) {
        return new VoucherGifts.Gift(variantId, 12L, "Móc khoá đôi", "SKU", "/img.jpg", 1, available, active);
    }

    @Test
    void prizeTableIs30Miss_30_15_5Vouchers_20Gift() {
        var prizes = IntStream.range(0, 100).mapToObj(CardFlipService::prizeForRoll).toList();
        assertThat(prizes.stream().filter(p -> p.type() == CardFlipService.PrizeType.MISS).count()).isEqualTo(30);
        assertThat(prizes.stream().filter(p -> Integer.valueOf(10_000).equals(p.amount())).count()).isEqualTo(30);
        assertThat(prizes.stream().filter(p -> Integer.valueOf(20_000).equals(p.amount())).count()).isEqualTo(15);
        assertThat(prizes.stream().filter(p -> Integer.valueOf(50_000).equals(p.amount())).count()).isEqualTo(5);
        assertThat(prizes.stream().filter(p -> p.type() == CardFlipService.PrizeType.GIFT).count()).isEqualTo(20);
        assertThat(CardFlipService.PRIZES.stream().mapToInt(CardFlipService.Prize::chancePercent).sum()).isEqualTo(100);
    }

    @Test
    void missIssuesNoVoucherButUsesAPlay() {
        roll(0);
        var result = game.play(7, 3);
        assertThat(result.prizeType()).isEqualTo("miss");
        assertThat(result.code()).isNull();
        verifyNoInteractions(vouchers, wallet);
        var captor = ArgumentCaptor.forClass(CardFlipPlay.class);
        verify(plays).save(captor.capture());
        assertThat(captor.getValue().getReward()).isNull();
        assertThat(captor.getValue().getPlayNo()).isEqualTo(1);
        assertThat(captor.getValue().getPlayedOn()).isEqualTo(TODAY);
    }

    @Test
    void voucherPrizeIsASharedPrivateVoucherUsedOnceByEachWinnerFrom200k() {
        roll(50); // 10K
        var result = game.play(7, 2);
        var captor = ArgumentCaptor.forClass(Voucher.class);
        verify(vouchers).saveAndFlush(captor.capture());
        Voucher voucher = captor.getValue();
        assertThat(voucher.getDiscountType()).isEqualTo("fixed");
        assertThat(voucher.getDiscountValue()).isEqualByComparingTo("10000");
        assertThat(voucher.getIsPublic()).isFalse();
        assertThat(voucher.getUsageLimit()).isZero(); // shared: each winner's record is used once
        assertThat(voucher.getMinInvoiceValue()).isEqualByComparingTo("200000");
        assertThat(voucher.getCode()).isEqualTo("GAPGAU-10K");
        assertThat(voucher.getEndDate()).isEqualTo(CardFlipService.TEMPLATE_END);
        verify(vouchers).lockPrizeTemplates();
        assertThat(result.prizeType()).isEqualTo("voucher");
        assertThat(result.expiresAt()).isEqualTo(NOW.plusDays(7));
        var owned = ArgumentCaptor.forClass(CustomerVoucher.class);
        verify(wallet).save(owned.capture());
        assertThat(owned.getValue().getCustomerId()).isEqualTo(7);
        assertThat(eligible(voucher, owned.getValue(), 7, 199_999).reason()).isEqualTo(VoucherEligibility.Reason.MIN_VALUE);
        assertThat(eligible(voucher, owned.getValue(), 7, 200_000).discountAmount()).isEqualByComparingTo("10000");
        assertThat(eligible(voucher, owned.getValue(), 8, 200_000).reason()).isEqualTo(VoucherEligibility.Reason.NOT_OWNED);
    }

    @Test
    void giftPrizeIssuesGiftVoucherForAGiftInStock() {
        roll(90);
        when(variants.findActiveGiftVariantIds()).thenReturn(List.of(94, 95));
        when(gifts.ofVariant(94, 1)).thenReturn(Optional.of(gift(94, 0, true)));   // out of stock: skipped
        when(gifts.ofVariant(95, 1)).thenReturn(Optional.of(gift(95, 3, true)));
        when(gifts.of(any())).thenReturn(Optional.of(gift(95, 3, true)));
        var result = game.play(7, 0);
        var captor = ArgumentCaptor.forClass(Voucher.class);
        verify(vouchers).saveAndFlush(captor.capture());
        Voucher voucher = captor.getValue();
        assertThat(voucher.getDiscountType()).isEqualTo("gift");
        assertThat(voucher.getGiftVariantId()).isEqualTo(95);
        assertThat(voucher.getCode()).isEqualTo("GAPGAU-QUA-95");
        assertThat(voucher.getGiftQuantity()).isEqualTo(1);
        assertThat(voucher.getDiscountValue()).isEqualByComparingTo("0");
        assertThat(voucher.getChannel()).isEqualTo("all");
        assertThat(result.prizeType()).isEqualTo("gift");
        assertThat(result.giftName()).isEqualTo("Móc khoá đôi");
    }

    @Test
    void giftPrizeWithoutAnyGiftInStockBecomesA10kVoucher() {
        roll(90);
        when(variants.findActiveGiftVariantIds()).thenReturn(List.of(94));
        when(gifts.ofVariant(94, 1)).thenReturn(Optional.of(gift(94, 0, true)));
        var result = game.play(7, 0);
        var captor = ArgumentCaptor.forClass(Voucher.class);
        verify(vouchers).saveAndFlush(captor.capture());
        assertThat(captor.getValue().getDiscountType()).isEqualTo("fixed");
        assertThat(captor.getValue().getDiscountValue()).isEqualByComparingTo("10000");
        assertThat(result.prizeType()).isEqualTo("voucher");
    }

    @Test
    void anExistingPrizeVoucherIsReusedNotCreatedAgain() {
        roll(50); // 10K
        Voucher prize = new Voucher();
        prize.setCode("GAPGAU-10K");
        prize.setDiscountType("fixed");
        prize.setDiscountValue(BigDecimal.valueOf(10_000));
        prize.setMinInvoiceValue(BigDecimal.valueOf(200_000));
        prize.setStartDate(NOW.minusDays(30));
        prize.setEndDate(CardFlipService.TEMPLATE_END);
        when(vouchers.findByCode("GAPGAU-10K")).thenReturn(Optional.of(prize));

        var result = game.play(7, 2);

        verify(vouchers, never()).saveAndFlush(any());
        verify(vouchers, never()).lockPrizeTemplates();
        var owned = ArgumentCaptor.forClass(CustomerVoucher.class);
        verify(wallet).save(owned.capture());
        assertThat(owned.getValue().getVoucher()).isSameAs(prize);
        assertThat(owned.getValue().getExpiresAt()).isEqualTo(NOW.plusDays(7));
        assertThat(result.code()).isEqualTo("GAPGAU-10K");
    }

    @Test
    void aPrizeVoucherSwitchedOffByTheAdminCountsAsAMiss() {
        roll(50);
        Voucher prize = new Voucher();
        prize.setCode("GAPGAU-10K");
        prize.setDiscountType("fixed");
        prize.setIsActive(false);
        when(vouchers.findByCode("GAPGAU-10K")).thenReturn(Optional.of(prize));

        var result = game.play(7, 2);

        assertThat(result.prizeType()).isEqualTo("miss");
        verifyNoInteractions(wallet);
    }

    @Test
    void threePlaysADayThenRefused() {
        roll(0);
        when(plays.countByCustomerIdAndPlayedOn(7, TODAY)).thenReturn(2L);
        game.play(7, 1);
        var captor = ArgumentCaptor.forClass(CardFlipPlay.class);
        verify(plays).save(captor.capture());
        assertThat(captor.getValue().getPlayNo()).isEqualTo(3);

        when(plays.countByCustomerIdAndPlayedOn(7, TODAY)).thenReturn(3L);
        assertThatThrownBy(() -> game.play(7, 1)).isInstanceOf(ConflictException.class).hasMessageContaining("3 lượt");
        verify(plays, times(1)).save(any());
        var order = inOrder(customers, plays);
        order.verify(customers).findForUpdate(7L);
        order.verify(plays).countByCustomerIdAndPlayedOn(7, TODAY);
    }

    @Test
    void invalidPositionNeverConsumesAPlay() {
        for (Integer index : new Integer[]{null, -1, 6}) {
            assertThatThrownBy(() -> game.play(7, index)).isInstanceOf(BadRequestException.class);
        }
        verifyNoInteractions(customers, plays, vouchers, wallet);
    }

    @Test
    void stateCountsPlaysLeftOnTheVietnamDayAndDoesNotWrite() {
        CardFlipPlay miss = new CardFlipPlay();
        miss.setPlayId(5L);
        miss.setPlayNo(1);
        miss.setCardIndex(2);
        miss.setPrizeType("miss");
        miss.setPlayedAt(NOW);
        when(plays.findByCustomerIdAndPlayedOnOrderByPlayNo(7, LocalDate.of(2026, 11, 30))).thenReturn(List.of(miss));
        when(plays.findTop9ByCustomerIdOrderByPlayedAtDescPlayIdDesc(7)).thenReturn(List.of(miss));
        var state = game.state(7);
        assertThat(state.dailyPlays()).isEqualTo(3);
        assertThat(state.playsLeft()).isEqualTo(2);
        assertThat(state.todayResults()).singleElement().extracting(CardFlipService.Result::prizeType).isEqualTo("miss");
        assertThat(state.nextPlayAt()).isEqualTo(LocalDateTime.of(2026, 12, 1, 0, 0));
        verifyNoInteractions(vouchers, wallet);
    }

    private VoucherEligibility.Result eligible(Voucher voucher, CustomerVoucher reward, int customerId, int subtotal) {
        return VoucherEligibility.evaluate(new VoucherEligibility.Input(voucher, NOW, BigDecimal.valueOf(subtotal),
                BigDecimal.ZERO, customerId, null, false, List.of(reward)));
    }

    @Test
    void bothEndpointsRequireShoppingRole() {
        assertThat(ApiAccessRules.accessOf("GET", "/api/v2/me/minigame")).isEqualTo(ApiAccessRules.Access.CUSTOMER);
        assertThat(ApiAccessRules.accessOf("POST", "/api/v2/me/minigame/plays")).isEqualTo(ApiAccessRules.Access.CUSTOMER);
    }
}
