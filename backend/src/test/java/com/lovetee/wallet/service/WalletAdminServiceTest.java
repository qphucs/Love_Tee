package com.lovetee.wallet.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.wallet.dto.WalletDtos.AdjustRequest;
import com.lovetee.wallet.dto.WalletDtos.ResolveTopupRequest;
import com.lovetee.wallet.entity.WalletTopup;
import com.lovetee.wallet.repository.WalletTopupRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Admin corrections: a mismatch top-up is credited with what really came, or closed; adjustments never go negative. */
class WalletAdminServiceTest {

    private InMemoryWallet wallet;
    private WalletTopup topup;
    private WalletAdminService service;

    @BeforeEach
    void setUp() {
        wallet = new InMemoryWallet().open(1L, 20_000);
        topup = WalletTopup.builder().topupId(5).topupCode("LTNAP000005").customerId(1L).amount(BigDecimal.valueOf(200_000))
                .receivedAmount(BigDecimal.valueOf(150_000)).status(WalletTopup.MISMATCH).providerTransactionId("FT9").build();
        WalletTopupRepository topups = mock(WalletTopupRepository.class);
        when(topups.findForUpdate(5)).thenReturn(Optional.of(topup));
        when(topups.save(any(WalletTopup.class))).thenAnswer(call -> call.getArgument(0));
        CustomerProfileRepository customers = mock(CustomerProfileRepository.class);
        when(customers.findById(1L)).thenReturn(Optional.of(CustomerProfile.builder().customerId(1L).accountId(11).build()));
        service = new WalletAdminService(wallet.service, mock(WalletQueryService.class), topups, customers,
                mock(NotificationService.class), wallet.clock);
    }

    private static ResolveTopupRequest resolve(String action) {
        ResolveTopupRequest request = new ResolveTopupRequest();
        request.setAction(action);
        request.setNote(" Khách chuyển thiếu ");
        return request;
    }

    @Test
    void creditingAMismatchAddsTheAmountReallyReceivedOnce() {
        service.resolveTopup(1, 5, resolve("credit"));

        assertThat(topup.getStatus()).isEqualTo("completed");
        assertThat(topup.getAdminNote()).isEqualTo("Khách chuyển thiếu");
        assertThat(topup.getProcessedByAccountId()).isEqualTo(1);
        assertThat(wallet.balance(1L)).isEqualByComparingTo("170000");
        assertThat(wallet.count("topup")).isEqualTo(1);
        assertThatThrownBy(() -> service.resolveTopup(1, 5, resolve("credit"))).isInstanceOf(ConflictException.class);
        assertThat(wallet.count("topup")).isEqualTo(1);
        assertThat(wallet.invariantViolations()).isEmpty();
    }

    @Test
    void closingAMismatchLeavesTheWalletAlone() {
        service.resolveTopup(1, 5, resolve("close"));

        assertThat(topup.getStatus()).isEqualTo("cancelled");
        assertThat(wallet.balance(1L)).isEqualByComparingTo("20000");
        assertThat(wallet.count("topup")).isZero();
    }

    @Test
    void anAdjustmentCannotMakeTheBalanceNegative() {
        AdjustRequest request = new AdjustRequest();
        request.setAmount(BigDecimal.valueOf(-30_000));
        request.setReason("Sửa sai");
        assertThatThrownBy(() -> service.adjust(1, 1L, request)).isInstanceOf(BadRequestException.class);
        assertThat(wallet.balance(1L)).isEqualByComparingTo("20000");
    }
}
