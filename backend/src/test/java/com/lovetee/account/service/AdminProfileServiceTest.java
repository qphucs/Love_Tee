package com.lovetee.account.service;

import com.lovetee.account.Account;
import com.lovetee.account.AccountRepository;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.staff.StaffProfile;
import com.lovetee.staff.StaffProfileRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.transaction.PlatformTransactionManager;

import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Every admin gets a customer profile (CUS code) and a staff profile (NV code), once, without duplicates. */
class AdminProfileServiceTest {

    private final AccountRepository accountRepository = mock(AccountRepository.class);
    private final CustomerProfileRepository customerRepository = mock(CustomerProfileRepository.class);
    private final StaffProfileRepository staffRepository = mock(StaffProfileRepository.class);
    private final List<CustomerProfile> customers = new ArrayList<>();
    private final List<StaffProfile> staff = new ArrayList<>();
    private AdminProfileService service;
    private Account admin;

    @BeforeEach
    void setUp() {
        admin = new Account();
        admin.setAccountId(1);
        admin.setEmail("admin@lovetee.com");
        admin.setRole("admin");
        admin.setStatus("active");
        when(accountRepository.getReferenceById(1)).thenReturn(admin);
        when(customerRepository.findByAccountId(1)).thenAnswer(call -> customers.stream().findFirst());
        when(staffRepository.findByAccount_AccountId(1)).thenAnswer(call -> staff.stream().findFirst());
        when(customerRepository.saveAndFlush(any(CustomerProfile.class))).thenAnswer(call -> {
            CustomerProfile profile = call.getArgument(0);
            if (profile.getCustomerId() == null) {
                profile.setCustomerId(42L);
                customers.add(profile);
            }
            return profile;
        });
        when(staffRepository.saveAndFlush(any(StaffProfile.class))).thenAnswer(call -> {
            StaffProfile profile = call.getArgument(0);
            if (profile.getStaffId() == null) {
                profile.setStaffId(7);
                staff.add(profile);
            }
            return profile;
        });
        when(staffRepository.codeFor(anyInt())).thenCallRealMethod();
        service = new AdminProfileService(accountRepository, customerRepository, staffRepository,
                mock(PlatformTransactionManager.class), mock(com.lovetee.myaccount.service.LoveIdService.class));
    }

    @Test
    void anAdminWithoutProfilesGetsBoth() {
        Long customerId = service.customerIdOf(admin);

        assertThat(customerId).isEqualTo(42L);
        assertThat(customers).singleElement().satisfies(profile -> {
            assertThat(profile.getCustomerCode()).isEqualTo("CUS000042");
            assertThat(profile.getFullName()).isEqualTo("admin@lovetee.com");
            assertThat(profile.getEmail()).isEqualTo("admin@lovetee.com");
            assertThat(profile.getAccountId()).isEqualTo(1);
        });
        assertThat(staff).singleElement().satisfies(profile -> {
            assertThat(profile.getStaffCode()).isEqualTo("NV007");
            assertThat(profile.getPositionName()).isEqualTo("Quản trị viên");
            assertThat(profile.getAccount()).isSameAs(admin);
        });
    }

    @Test
    void theStaffNameAndPhoneAreReusedAndNothingIsCreatedTwice() {
        staff.add(StaffProfile.builder().staffId(3).staffCode("MGR001").fullName("Trần Quản Lý").phone("0999999991")
                .account(admin).build());

        service.ensureProfiles(admin);
        service.ensureProfiles(admin);
        service.customerIdOf(admin);

        assertThat(staff).hasSize(1);
        assertThat(customers).singleElement().satisfies(profile -> {
            assertThat(profile.getFullName()).isEqualTo("Trần Quản Lý");
            assertThat(profile.getPhone()).isEqualTo("0999999991");
        });
    }

    @Test
    void aPhoneOrEmailAlreadyUsedByAnotherCustomerIsLeftEmpty() {
        staff.add(StaffProfile.builder().staffId(3).staffCode("MGR001").fullName("Trần Quản Lý").phone("0911111111")
                .account(admin).build());
        when(customerRepository.existsByPhone("0911111111")).thenReturn(true);
        when(customerRepository.existsByEmail("admin@lovetee.com")).thenReturn(true);

        service.ensureProfiles(admin);

        assertThat(customers).singleElement().satisfies(profile -> {
            assertThat(profile.getPhone()).isNull();
            assertThat(profile.getEmail()).isNull();
        });
    }

    @Test
    void whenAnotherRequestCreatedTheProfileFirstItIsReadAgain() {
        CustomerProfile createdElsewhere = CustomerProfile.builder().customerId(55L).customerCode("CUS000055")
                .accountId(1).fullName("admin@lovetee.com").build();
        staff.add(StaffProfile.builder().staffId(3).staffCode("NV003").fullName("Admin").account(admin).build());
        when(customerRepository.saveAndFlush(any(CustomerProfile.class))).thenAnswer(call -> {
            customers.add(createdElsewhere); // the other request won the race (UNIQUE account_id)
            throw new DataIntegrityViolationException("UX_customer_profiles_account_not_null");
        });

        assertThat(service.ensureProfiles(admin)).isEqualTo(55L);
    }

    @Test
    void onlyAdminsGetProfilesHere() {
        Account customer = new Account();
        customer.setAccountId(2);
        customer.setRole("customer");
        assertThatThrownBy(() -> service.ensureProfiles(customer)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void atStartupEveryActiveAdminIsCompleted() {
        when(accountRepository.findByRoleInAndStatus(List.of("admin"), "active")).thenReturn(List.of(admin));
        service.run(null);
        assertThat(customers).hasSize(1);
        assertThat(staff).hasSize(1);
    }
}
