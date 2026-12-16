package com.lovetee.wallet.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.wallet.dto.WalletDtos.AdjustRequest;
import com.lovetee.wallet.dto.WalletDtos.ResolveTopupRequest;
import com.lovetee.wallet.dto.WalletDtos.ResolveTransferRequest;
import com.lovetee.wallet.entity.PaymentWebhookEvent;
import com.lovetee.wallet.entity.WalletTopup;
import com.lovetee.wallet.repository.PaymentWebhookEventRepository;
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
    private PaymentWebhookEvent stray;
    private PaymentWebhookEventRepository events;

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
        when(customers.findByCustomerCode("KH0001")).thenReturn(Optional.of(CustomerProfile.builder().customerId(1L).accountId(11).build()));
        when(customers.findByCustomerCode("KH0099")).thenReturn(Optional.of(CustomerProfile.builder().customerId(99L).build()));
        stray = PaymentWebhookEvent.builder().eventId(7).provider("sepay").providerTransactionId("FT77")
                .amount(BigDecimal.valueOf(219_000)).result(PaymentWebhookEvent.UNMATCHED).build();
        events = mock(PaymentWebhookEventRepository.class);
        when(events.findForUpdate(7)).thenReturn(Optional.of(stray));
        when(events.saveAndFlush(any(PaymentWebhookEvent.class))).thenAnswer(call -> call.getArgument(0));
        service = new WalletAdminService(wallet.service, mock(WalletQueryService.class), topups, events,
                new BankReferenceGuard(mock(com.lovetee.checkout.repository.InvoiceRefundRepository.class),
                        mock(com.lovetee.wallet.repository.WalletWithdrawalRepository.class), events), customers,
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

    private static ResolveTransferRequest settle(String action, String customerCode, String reference) {
        ResolveTransferRequest request = new ResolveTransferRequest();
        request.setAction(action);
        request.setCustomerCode(customerCode);
        request.setReference(reference);
        request.setNote(" Tiền về sau khi đơn đã huỷ ");
        return request;
    }

    @Test
    void aStrayTransferCreditedToAWalletIsCreditedOnce() {
        service.resolveTransfer(3, 7, settle("wallet", "KH0001", null));

        assertThat(wallet.balance(1L)).isEqualByComparingTo("239000");
        assertThat(stray.getResolution()).isEqualTo("wallet");
        assertThat(stray.getResolvedCustomerId()).isEqualTo(1L);
        assertThat(stray.getResolvedByAccountId()).isEqualTo(3);
        assertThat(stray.getResolutionNote()).isEqualTo("Tiền về sau khi đơn đã huỷ");
        assertThatThrownBy(() -> service.resolveTransfer(3, 7, settle("wallet", "KH0001", null)))
                .isInstanceOf(ConflictException.class);
        assertThat(wallet.balance(1L)).isEqualByComparingTo("239000");
        assertThat(wallet.invariantViolations()).isEmpty();
    }

    @Test
    void aWalkInCustomerHasNoWalletToCredit() {
        assertThatThrownBy(() -> service.resolveTransfer(3, 7, settle("wallet", "KH0099", null)))
                .isInstanceOf(BadRequestException.class);
        assertThat(stray.getResolution()).isNull();
    }

    @Test
    void sendingBackByBankNeedsAReferenceUsedOnlyOnce() {
        assertThatThrownBy(() -> service.resolveTransfer(3, 7, settle("bank", null, " ")))
                .isInstanceOf(BadRequestException.class);
        when(events.existsByResolutionReference("FT-BACK-1")).thenReturn(true);
        assertThatThrownBy(() -> service.resolveTransfer(3, 7, settle("bank", null, "FT-BACK-1")))
                .isInstanceOf(ConflictException.class);

        service.resolveTransfer(3, 7, settle("bank", null, " FT-BACK-2 "));

        assertThat(stray.getResolution()).isEqualTo("bank");
        assertThat(stray.getResolutionReference()).isEqualTo("FT-BACK-2");
        assertThat(wallet.balance(1L)).isEqualByComparingTo("20000");
    }

    @Test
    void aMatchedTransferOrATopupMismatchIsNotSettledHere() {
        stray.setResult(PaymentWebhookEvent.MATCHED);
        assertThatThrownBy(() -> service.resolveTransfer(3, 7, settle("note", null, null))).isInstanceOf(ConflictException.class);
        stray.setResult(PaymentWebhookEvent.MISMATCH);
        stray.setTopupId(5);
        assertThatThrownBy(() -> service.resolveTransfer(3, 7, settle("note", null, null))).isInstanceOf(ConflictException.class);
        stray.setTopupId(null);
        service.resolveTransfer(3, 7, settle("note", null, null)); // an order paid with another amount
        assertThat(stray.getResolution()).isEqualTo("note");
    }
}
