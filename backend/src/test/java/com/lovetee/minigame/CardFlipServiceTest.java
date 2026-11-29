package com.lovetee.minigame;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.security.ApiAccessRules;
import com.lovetee.voucher.entity.CustomerVoucher;
import com.lovetee.voucher.entity.Voucher;
import com.lovetee.voucher.repository.CustomerVoucherRepository;
import com.lovetee.voucher.repository.VoucherRepository;
import com.lovetee.voucher.service.VoucherEligibility;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.math.BigDecimal;
import java.time.*;
import java.util.List;
import java.util.Optional;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class CardFlipServiceTest {
    private CardFlipPlayRepository plays;
    private CustomerProfileRepository customers;
    private VoucherRepository vouchers;
    private CustomerVoucherRepository wallet;
    private CardFlipService game;
    // UTC date is Nov 29; Vietnam has already entered Nov 30.
    private static final LocalDateTime NOW = LocalDateTime.of(2026, 11, 30, 0, 30);

    @BeforeEach
    void setup() {
        plays = mock(CardFlipPlayRepository.class);
        customers = mock(CustomerProfileRepository.class);
        vouchers = mock(VoucherRepository.class);
        wallet = mock(CustomerVoucherRepository.class);
        game = new CardFlipService(plays, customers, vouchers, wallet,
                Clock.fixed(Instant.parse("2026-11-29T17:30:00Z"), ZoneOffset.UTC));
        when(customers.findForUpdate(7L)).thenReturn(Optional.of(new CustomerProfile()));
        when(plays.save(any())).thenAnswer(call -> { CardFlipPlay play = call.getArgument(0); play.setPlayId(1L); return play; });
    }

    @Test
    void awardsPrivateSingleUseVoucherForOrdersFrom200kAndRecordsVietnamDay() {
        var result = game.play(7, 3);
        var captor = ArgumentCaptor.forClass(Voucher.class);
        verify(vouchers).save(captor.capture());
        Voucher voucher = captor.getValue();
        assertThat(voucher.getDiscountValue()).isIn(BigDecimal.valueOf(10_000), BigDecimal.valueOf(20_000), BigDecimal.valueOf(50_000));
        assertThat(voucher.getIsPublic()).isFalse();
        assertThat(voucher.getUsageLimit()).isEqualTo(1);
        assertThat(voucher.getMinInvoiceValue()).isEqualByComparingTo("200000");
        assertThat(voucher.getCode()).matches("FLIP-[A-F0-9]{24}");
        assertThat(result.playedAt()).isEqualTo(NOW);
        assertThat(result.expiresAt()).isEqualTo(NOW.plusDays(7));
        var playCaptor = ArgumentCaptor.forClass(CardFlipPlay.class);
        verify(plays).save(playCaptor.capture());
        assertThat(playCaptor.getValue().getPlayedOn()).isEqualTo(NOW.toLocalDate());
        assertThat(playCaptor.getValue().getCardIndex()).isEqualTo(3);
        CustomerVoucher owned = playCaptor.getValue().getReward();
        assertThat(owned.getCustomerId()).isEqualTo(7);
        assertThat(owned.getStatus()).isEqualTo("available");
        // Existing checkout rules accept exactly 200k, reject a smaller order and another customer's code.
        assertThat(eligible(voucher, owned, 7, 199_999).reason()).isEqualTo(VoucherEligibility.Reason.MIN_VALUE);
        assertThat(eligible(voucher, owned, 7, 200_000).discountAmount()).isEqualByComparingTo(result.amount());
        assertThat(eligible(voucher, owned, 8, 200_000).reason()).isEqualTo(VoucherEligibility.Reason.NOT_OWNED);
        owned.setStatus("used");
        assertThat(eligible(voucher, owned, 7, 200_000).valid()).isFalse();
    }

    private VoucherEligibility.Result eligible(Voucher voucher, CustomerVoucher reward, int customerId, int subtotal) {
        return VoucherEligibility.evaluate(new VoucherEligibility.Input(voucher, NOW, BigDecimal.valueOf(subtotal),
                BigDecimal.ZERO, customerId, null, false, List.of(reward)));
    }

    @Test
    void repeatedRequestReturnsOriginalAwardWithoutIssuingAgain() {
        game.play(7, 2);
        var captor = ArgumentCaptor.forClass(CardFlipPlay.class);
        verify(plays).save(captor.capture());
        when(plays.findByCustomerIdAndPlayedOn(7, NOW.toLocalDate())).thenReturn(Optional.of(captor.getValue()));
        var retry = game.play(7, 5);
        assertThat(retry.cardIndex()).isEqualTo(2);
        verify(vouchers, times(1)).save(any());
        verify(wallet, times(1)).save(any());
        verify(plays, times(1)).save(any());
        var order = inOrder(customers, plays);
        order.verify(customers).findForUpdate(7L);
        order.verify(plays).findByCustomerIdAndPlayedOn(7, NOW.toLocalDate());
    }

    @Test
    void invalidCardNeverConsumesALimitOrIssuesAReward() {
        for (Integer index : new Integer[]{null, -1, 6}) {
            assertThatThrownBy(() -> game.play(7, index)).isInstanceOf(BadRequestException.class);
        }
        verifyNoInteractions(customers, plays, vouchers, wallet);
    }

    @Test
    void dailyStatusUsesVietnamMidnightAndDoesNotWrite() {
        when(plays.findTop7ByCustomerIdOrderByPlayedOnDesc(7)).thenReturn(List.of());
        var state = game.state(7);
        assertThat(state.playedToday()).isFalse();
        assertThat(state.nextPlayAt()).isEqualTo(LocalDateTime.of(2026, 12, 1, 0, 0));
        verify(plays).findByCustomerIdAndPlayedOn(7, LocalDate.of(2026, 11, 30));
        verifyNoInteractions(vouchers, wallet);
    }

    @Test
    void prizeDistributionIsExactly60_30_10() {
        var rolls = IntStream.range(0, 100).map(CardFlipService::prizeForRoll).boxed().toList();
        assertThat(rolls.stream().filter(amount -> amount == 10_000).count()).isEqualTo(60);
        assertThat(rolls.stream().filter(amount -> amount == 20_000).count()).isEqualTo(30);
        assertThat(rolls.stream().filter(amount -> amount == 50_000).count()).isEqualTo(10);
    }

    @Test
    void bothEndpointsRequireShoppingRole() {
        assertThat(ApiAccessRules.accessOf("GET", "/api/v2/me/minigame")).isEqualTo(ApiAccessRules.Access.CUSTOMER);
        assertThat(ApiAccessRules.accessOf("POST", "/api/v2/me/minigame/plays")).isEqualTo(ApiAccessRules.Access.CUSTOMER);
    }
}
