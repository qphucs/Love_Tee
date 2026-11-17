package com.lovetee.customer.service;

import com.lovetee.account.Account;
import com.lovetee.account.AccountRepository;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.couple.repository.CoupleRepository;
import com.lovetee.customer.dto.CustomerDtos.CustomerSummary;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerAddressRepository;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.customer.repository.CustomerQuery;
import com.lovetee.staff.StaffAccessService;
import com.lovetee.voucher.service.VoucherService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Locking from the customer pages: a customer's account follows; the admin's own shopping profile is refused. */
class CustomerLockTest {

    private final CustomerProfileRepository customerRepository = mock(CustomerProfileRepository.class);
    private final AccountRepository accountRepository = mock(AccountRepository.class);
    private final CustomerQuery customerQuery = mock(CustomerQuery.class);
    private CustomerManagementService service;

    @BeforeEach
    void setUp() {
        service = new CustomerManagementService(customerRepository, mock(CustomerAddressRepository.class),
                accountRepository, mock(CoupleRepository.class), mock(com.lovetee.couple.repository.MilestoneRepository.class),
                mock(com.lovetee.couple.service.LoveDayCalculator.class), customerQuery, mock(StaffAccessService.class),
                mock(VoucherService.class));
        profile(10L, 100, "customer");
        profile(11L, 1, "admin");
        when(customerQuery.findOne(anyLong())).thenAnswer(call -> Optional.of(new CustomerSummary(call.getArgument(0),
                "CUS", "Tên", null, null, null, null, 0, "blocked", true, false, 0, BigDecimal.ZERO, null, null, null, null, null)));
    }

    private void profile(long customerId, int accountId, String role) {
        CustomerProfile profile = CustomerProfile.builder().customerId(customerId).accountId(accountId)
                .customerCode("CUS0000" + customerId).fullName("Tên").status("active").build();
        Account account = new Account();
        account.setAccountId(accountId);
        account.setRole(role);
        account.setStatus("active");
        when(customerRepository.findById(customerId)).thenReturn(Optional.of(profile));
        when(accountRepository.findById(accountId)).thenReturn(Optional.of(account));
    }

    @Test
    void lockingACustomerLocksTheirAccount() {
        service.setStatus(10L, "blocked");

        assertThat(customerRepository.findById(10L).orElseThrow().getStatus()).isEqualTo("blocked");
        assertThat(accountRepository.findById(100).orElseThrow().getStatus()).isEqualTo("blocked");
    }

    @Test
    void theCustomerProfileOfAnAdminCannotBeLocked() {
        assertThatThrownBy(() -> service.setStatus(11L, "blocked"))
                .isInstanceOf(ConflictException.class).hasMessageContaining("tài khoản quản trị");

        assertThat(customerRepository.findById(11L).orElseThrow().getStatus()).isEqualTo("active");
        assertThat(accountRepository.findById(1).orElseThrow().getStatus()).isEqualTo("active");
        verify(customerRepository, never()).saveAndFlush(any());
    }
}
