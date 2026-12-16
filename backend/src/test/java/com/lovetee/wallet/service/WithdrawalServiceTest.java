package com.lovetee.wallet.service;

import com.lovetee.account.service.AccountDirectory;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.exception.TooManyRequestsException;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.myaccount.service.PasswordConfirmation;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.wallet.dto.WalletDtos.WithdrawalRequest;
import com.lovetee.wallet.dto.WalletDtos.WithdrawalView;
import com.lovetee.wallet.entity.CustomerBankAccount;
import com.lovetee.wallet.entity.WalletWithdrawal;
import com.lovetee.wallet.repository.WalletWithdrawalRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Withdrawals: debited at once, limits, only to an own verified account, cancel / reject give the money back. */
class WithdrawalServiceTest {

    private static final CustomerBankAccount VERIFIED = CustomerBankAccount.builder().bankAccountId(5).customerId(1L)
            .bankCode("VCB").bankName("Vietcombank").accountNumber("0123456789").accountHolder("NGUYEN VAN A")
            .status(CustomerBankAccount.VERIFIED).build();

    private InMemoryWallet wallet;
    private final Map<Integer, WalletWithdrawal> rows = new LinkedHashMap<>();
    private PasswordConfirmation password;
    private WithdrawalService service;

    private com.lovetee.checkout.repository.InvoiceRefundRepository usedReferences;

    @BeforeEach
    void setUp() {
        wallet = new InMemoryWallet().open(1L, 30_000_000).open(2L, 1_000_000);
        BankAccountService banks = mock(BankAccountService.class);
        when(banks.verifiedAccount(1L, 5)).thenReturn(VERIFIED);
        when(banks.verifiedAccount(1L, 6)).thenThrow(new ConflictException("Tài khoản chưa được xác minh"));
        when(banks.verifiedAccount(eq(2L), anyInt())).thenThrow(new ResourceNotFoundException("Không tìm thấy tài khoản"));
        password = mock(PasswordConfirmation.class);
        when(password.verify(eq(10), eq("wrong"))).thenThrow(new BadRequestException("Mật khẩu hiện tại không đúng"));
        CustomerProfileRepository customers = mock(CustomerProfileRepository.class);
        when(customers.findById(anyLong())).thenAnswer(call -> Optional.of(CustomerProfile.builder()
                .customerId(call.getArgument(0)).accountId(10).build()));
        AccountDirectory directory = mock(AccountDirectory.class);
        when(directory.displayNames(any())).thenReturn(Map.of(1, "Admin"));
        WalletWithdrawalRepository withdrawals = repository();
        usedReferences = mock(com.lovetee.checkout.repository.InvoiceRefundRepository.class);
        service = new WithdrawalService(withdrawals, new BankReferenceGuard(usedReferences, withdrawals,
                mock(com.lovetee.wallet.repository.PaymentWebhookEventRepository.class)), wallet.service, banks, password, customers,
                mock(NotificationService.class), directory, wallet.clock);
    }

    private WalletWithdrawalRepository repository() {
        WalletWithdrawalRepository repository = mock(WalletWithdrawalRepository.class);
        AtomicInteger ids = new AtomicInteger();
        when(repository.saveAndFlush(any(WalletWithdrawal.class))).thenAnswer(call -> {
            WalletWithdrawal row = call.getArgument(0);
            row.setWithdrawalId(ids.incrementAndGet());
            row.setWithdrawalCode(String.format("LTRUT%06d", row.getWithdrawalId()));
            rows.put(row.getWithdrawalId(), row);
            return row;
        });
        when(repository.save(any(WalletWithdrawal.class))).thenAnswer(call -> call.getArgument(0));
        when(repository.findForUpdate(anyInt())).thenAnswer(call -> Optional.ofNullable(rows.get((Integer) call.getArgument(0))));
        when(repository.countCounted(anyLong(), any(), any())).thenAnswer(call -> counted(call.getArgument(0), call.getArgument(1),
                call.getArgument(2)).count());
        when(repository.sumCounted(anyLong(), any(), any())).thenAnswer(call -> counted(call.getArgument(0), call.getArgument(1),
                call.getArgument(2)).map(WalletWithdrawal::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add));
        return repository;
    }

    private java.util.stream.Stream<WalletWithdrawal> counted(Long customerId, LocalDateTime from, LocalDateTime to) {
        return rows.values().stream().filter(row -> row.getCustomerId().equals(customerId)
                && !row.getCreatedAt().isBefore(from) && row.getCreatedAt().isBefore(to)
                && !List.of("cancelled", "rejected").contains(row.getStatus()));
    }

    private WithdrawalView withdraw(long amount) {
        return withdraw(1L, 5, amount, "secret");
    }

    private WithdrawalView withdraw(Long customerId, int bankAccountId, long amount, String pass) {
        WithdrawalRequest request = new WithdrawalRequest();
        request.setAmount(BigDecimal.valueOf(amount));
        request.setBankAccountId(bankAccountId);
        request.setCurrentPassword(pass);
        return service.create(10, customerId, request);
    }

    @Test
    void theWalletIsDebitedAtOnceWithASnapshotOfTheAccount() {
        WithdrawalView view = withdraw(500_000);

        assertThat(view.withdrawalCode()).isEqualTo("LTRUT000001");
        assertThat(view.status()).isEqualTo("pending");
        assertThat(view.accountNumberMasked()).isEqualTo("****6789");
        assertThat(view.fee()).isEqualByComparingTo("0");
        assertThat(rows.get(1).getAccountNumber()).isEqualTo("0123456789");
        assertThat(wallet.balance(1L)).isEqualByComparingTo("29500000");
        assertThat(wallet.count("withdraw")).isEqualTo(1);
        assertThat(wallet.invariantViolations()).isEmpty();
    }

    @Test
    void moreThanTheBalanceAndAmountRulesAreRefused() {
        assertThatThrownBy(() -> withdraw(1L, 5, 49_000, "secret")).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> withdraw(1L, 5, 50_500, "secret")).isInstanceOf(BadRequestException.class);
        wallet.balances.put(1L, BigDecimal.valueOf(100_000));
        assertThatThrownBy(() -> withdraw(100_001_000L)).isInstanceOf(BadRequestException.class)
                .hasMessageContaining("số dư");
        assertThat(rows).isEmpty();
    }

    @Test
    void wrongPasswordAndUnverifiedAccountsAreRefusedWithoutTouchingTheWallet() {
        assertThatThrownBy(() -> withdraw(1L, 5, 100_000, "wrong")).isInstanceOf(BadRequestException.class)
                .hasMessageContaining("Mật khẩu");
        assertThatThrownBy(() -> withdraw(1L, 6, 100_000, "secret")).isInstanceOf(ConflictException.class)
                .hasMessageContaining("xác minh");
        assertThatThrownBy(() -> withdraw(2L, 5, 100_000, "secret")).isInstanceOf(ResourceNotFoundException.class);
        assertThat(wallet.balance(1L)).isEqualByComparingTo("30000000");
        assertThat(rows).isEmpty();
    }

    @Test
    void atMostThreeRequestsAndTwentyMillionPerDay() {
        withdraw(5_000_000);
        withdraw(5_000_000);
        assertThatThrownBy(() -> withdraw(10_001_000)).isInstanceOf(BadRequestException.class)
                .hasMessageContaining("20.000.000");
        withdraw(10_000_000);
        assertThatThrownBy(() -> withdraw(50_000)).isInstanceOf(TooManyRequestsException.class);
    }

    @Test
    void cancellingWhilePendingGivesTheMoneyBack() {
        WithdrawalView view = withdraw(500_000);

        WithdrawalView cancelled = service.cancel(10, 1L, view.withdrawalId());

        assertThat(cancelled.status()).isEqualTo("cancelled");
        assertThat(wallet.balance(1L)).isEqualByComparingTo("30000000");
        assertThat(wallet.count("withdraw_reversal")).isEqualTo(1);
        assertThatThrownBy(() -> service.cancel(10, 1L, view.withdrawalId())).isInstanceOf(ConflictException.class);
        assertThat(wallet.invariantViolations()).isEmpty();
    }

    @Test
    void anotherCustomerCannotCancel() {
        WithdrawalView view = withdraw(500_000);
        assertThatThrownBy(() -> service.cancel(20, 2L, view.withdrawalId())).isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void adminApprovesCompletesOrRejectsWithReversal() {
        WithdrawalView first = withdraw(500_000);
        WithdrawalView second = withdraw(300_000);

        assertThat(service.approve(1, first.withdrawalId()).status()).isEqualTo("approved");
        var done = service.complete(1, first.withdrawalId(), " FT26294 ");
        assertThat(done.status()).isEqualTo("completed");
        assertThat(done.transferReference()).isEqualTo("FT26294");
        assertThat(done.processedByName()).isEqualTo("Admin");
        assertThatThrownBy(() -> service.reject(1, first.withdrawalId(), "x")).isInstanceOf(ConflictException.class);

        var rejected = service.reject(1, second.withdrawalId(), "Sai tên chủ tài khoản");
        assertThat(rejected.status()).isEqualTo("rejected");
        assertThat(rejected.rejectReason()).isEqualTo("Sai tên chủ tài khoản");
        assertThat(wallet.balance(1L)).isEqualByComparingTo("29500000");
        assertThat(wallet.invariantViolations()).isEmpty();
    }

    @Test
    void aBankReferenceAlreadyUsedForARefundIsRefusedForAWithdrawal() {
        when(usedReferences.existsByTransferReference("FT-DUNG-ROI")).thenReturn(true);

        WithdrawalView view = withdraw(500_000);

        assertThatThrownBy(() -> service.complete(1, view.withdrawalId(), " FT-DUNG-ROI "))
                .isInstanceOf(ConflictException.class).hasMessageContaining("FT-DUNG-ROI");
        assertThat(rows.get(view.withdrawalId()).getStatus()).isEqualTo("pending");
    }

    @Test
    void anApprovedRequestIsRejectedOnlyAfterSayingNothingWasTransferred() {
        WithdrawalView view = withdraw(500_000);
        service.approve(1, view.withdrawalId());

        assertThatThrownBy(() -> service.reject(1, view.withdrawalId(), "Sai số tài khoản")).isInstanceOf(BadRequestException.class);
        assertThat(wallet.count("withdraw_reversal")).isZero();

        assertThat(service.reject(1, view.withdrawalId(), "Sai số tài khoản", true).status()).isEqualTo("rejected");
        assertThat(wallet.balance(1L)).isEqualByComparingTo("30000000");
    }
}
