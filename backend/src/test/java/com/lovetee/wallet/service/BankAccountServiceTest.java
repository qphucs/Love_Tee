package com.lovetee.wallet.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.myaccount.service.PasswordConfirmation;
import com.lovetee.wallet.bank.BankAccountVerifier;
import com.lovetee.wallet.bank.BankCatalog;
import com.lovetee.wallet.bank.HolderNames;
import com.lovetee.wallet.config.DemoMode;
import com.lovetee.wallet.config.PaymentProperties;
import com.lovetee.wallet.dto.WalletDtos.BankAccountRequest;
import com.lovetee.wallet.dto.WalletDtos.BankAccountView;
import com.lovetee.wallet.entity.CustomerBankAccount;
import com.lovetee.wallet.repository.CustomerBankAccountRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Linked bank accounts: own name only, at most 5, one default, masked numbers, verification before withdrawals. */
class BankAccountServiceTest {

    private final Map<Integer, CustomerBankAccount> rows = new LinkedHashMap<>();
    private PasswordConfirmation password;
    private BankAccountService service;

    @BeforeEach
    void setUp() {
        password = mock(PasswordConfirmation.class);
        when(password.verify(10, "wrong")).thenThrow(new BadRequestException("Mật khẩu hiện tại không đúng"));
        CustomerProfileRepository customers = mock(CustomerProfileRepository.class);
        when(customers.findForUpdate(1L)).thenReturn(Optional.of(CustomerProfile.builder().customerId(1L).fullName("Phạm  Thu Hiền").build()));
        service = build(new MockEnvironment(), customers);
    }

    private BankAccountService build(MockEnvironment environment, CustomerProfileRepository customers) {
        PaymentProperties properties = new PaymentProperties("demo", 30, null, null);
        return new BankAccountService(repository(), customers, password, new BankCatalog(new ObjectMapper()),
                mock(BankAccountVerifier.class), new DemoMode(properties, environment), InMemoryWallet.fixedClock());
    }

    private CustomerBankAccountRepository repository() {
        CustomerBankAccountRepository repository = mock(CustomerBankAccountRepository.class);
        AtomicInteger ids = new AtomicInteger();
        when(repository.saveAndFlush(any(CustomerBankAccount.class))).thenAnswer(call -> {
            CustomerBankAccount row = call.getArgument(0);
            if (row.getBankAccountId() == null) {
                row.setBankAccountId(ids.incrementAndGet());
            }
            rows.put(row.getBankAccountId(), row);
            long defaults = rows.values().stream().filter(r -> r.getIsActive() && r.getIsDefault()).count();
            assertThat(defaults).as("UX_customer_bank_accounts_default").isLessThanOrEqualTo(1);
            return row;
        });
        when(repository.save(any(CustomerBankAccount.class))).thenAnswer(call -> call.getArgument(0));
        when(repository.findActive(anyLong())).thenAnswer(call -> rows.values().stream()
                .filter(r -> r.getIsActive() && r.getCustomerId().equals(call.getArgument(0)))
                .sorted(Comparator.comparing((CustomerBankAccount r) -> !r.getIsDefault())
                        .thenComparing(CustomerBankAccount::getBankAccountId, Comparator.reverseOrder()))
                .toList());
        when(repository.findOwnActive(anyLong(), anyInt())).thenAnswer(call -> Optional.ofNullable(rows.get((Integer) call.getArgument(1)))
                .filter(r -> r.getIsActive() && r.getCustomerId().equals(call.getArgument(0))));
        when(repository.countByCustomerIdAndIsActiveTrue(anyLong())).thenAnswer(call -> rows.values().stream()
                .filter(r -> r.getIsActive() && r.getCustomerId().equals(call.getArgument(0))).count());
        when(repository.existsByCustomerIdAndBankCodeAndAccountNumberAndIsActiveTrue(anyLong(), anyString(), anyString()))
                .thenAnswer(call -> rows.values().stream().anyMatch(r -> r.getIsActive()
                        && r.getCustomerId().equals(call.getArgument(0)) && r.getBankCode().equals(call.getArgument(1))
                        && r.getAccountNumber().equals(call.getArgument(2))));
        return repository;
    }

    private BankAccountView add(String bank, String number, String holder) {
        BankAccountRequest request = new BankAccountRequest();
        request.setBankCode(bank);
        request.setAccountNumber(number);
        request.setAccountHolder(holder);
        request.setCurrentPassword("secret");
        return service.add(10, 1L, request);
    }

    @Test
    void holderNamesAreComparedWithoutMarks() {
        assertThat(HolderNames.normalize("  Phạm  thu hiền ")).isEqualTo("PHAM THU HIEN");
        assertThat(HolderNames.normalize("Đặng Đức")).isEqualTo("DANG DUC");
        assertThat(HolderNames.sameName("PHAM THU HIEN", "Phạm Thu Hiền")).isTrue();
        assertThat(HolderNames.sameName("", "")).isFalse();
    }

    @Test
    void theFirstAccountIsDefaultPendingAndMasked() {
        BankAccountView view = add("vcb", "0123456789", "pham thu hien");

        assertThat(view.isDefault()).isTrue();
        assertThat(view.status()).isEqualTo("pending_verification");
        assertThat(view.accountNumberMasked()).isEqualTo("****6789");
        assertThat(view.accountHolder()).isEqualTo("PHAM THU HIEN");
        assertThat(view.bankName()).isEqualTo("Vietcombank");
        assertThat(view.canSimulateVerify()).isTrue();
        assertThat(add("TCB", "1903555", "Phạm Thu Hiền").isDefault()).isFalse();
    }

    @Test
    void anyHolderNameCanBeLinkedAndAdminVerifiesIt() {
        assertThat(add("VCB", "0123456789", "VU QUANG PHUC").status()).isEqualTo("pending_verification");
        assertThatThrownBy(() -> add("XYZ", "0123456789", "PHAM THU HIEN")).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> add("VCB", "0123456789", "  ")).isInstanceOf(BadRequestException.class);
        assertThat(rows).hasSize(1);
    }

    @Test
    void atMostFiveAccountsAndNoDuplicate() {
        add("VCB", "0123456789", "PHAM THU HIEN");
        assertThatThrownBy(() -> add("VCB", "0123456789", "PHAM THU HIEN")).isInstanceOf(ConflictException.class);
        for (int i = 0; i < 4; i++) {
            add("MB", "99900" + i, "PHAM THU HIEN");
        }
        assertThatThrownBy(() -> add("ACB", "77777777", "PHAM THU HIEN")).isInstanceOf(ConflictException.class)
                .hasMessageContaining("5");
    }

    @Test
    void removingNeedsThePasswordAndTheNextAccountBecomesDefault() {
        BankAccountView first = add("VCB", "0123456789", "PHAM THU HIEN");
        BankAccountView second = add("TCB", "1903555", "PHAM THU HIEN");

        assertThatThrownBy(() -> service.remove(10, 1L, first.bankAccountId(), "wrong")).isInstanceOf(BadRequestException.class);
        service.remove(10, 1L, first.bankAccountId(), "secret");

        List<BankAccountView> left = service.list(1L);
        assertThat(left).extracting(BankAccountView::bankAccountId).containsExactly(second.bankAccountId());
        assertThat(left.get(0).isDefault()).isTrue();
        assertThat(rows.get(first.bankAccountId()).getIsActive()).isFalse(); // soft delete
    }

    @Test
    void setDefaultKeepsExactlyOneDefault() {
        add("VCB", "0123456789", "PHAM THU HIEN");
        BankAccountView second = add("TCB", "1903555", "PHAM THU HIEN");

        service.setDefault(1L, second.bankAccountId());

        assertThat(service.list(1L)).filteredOn(BankAccountView::isDefault).extracting(BankAccountView::bankAccountId)
                .containsExactly(second.bankAccountId());
    }

    @Test
    void onlyVerifiedAccountsReceiveMoney() {
        BankAccountView view = add("VCB", "0123456789", "PHAM THU HIEN");
        assertThatThrownBy(() -> service.verifiedAccount(1L, view.bankAccountId())).isInstanceOf(ConflictException.class);

        service.simulateVerification(1L, view.bankAccountId(), "verified");

        assertThat(service.verifiedAccount(1L, view.bankAccountId()).getStatus()).isEqualTo("verified");
        assertThatThrownBy(() -> service.verifiedAccount(2L, view.bankAccountId())).isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void theDemoVerificationButtonDoesNotExistInProd() {
        add("VCB", "0123456789", "PHAM THU HIEN");
        CustomerProfileRepository customers = mock(CustomerProfileRepository.class);
        MockEnvironment prodEnvironment = new MockEnvironment();
        prodEnvironment.setActiveProfiles("prod");
        BankAccountService prod = build(prodEnvironment, customers);
        assertThatThrownBy(() -> prod.simulateVerification(1L, 1, "verified")).isInstanceOf(ResourceNotFoundException.class);
    }
}
