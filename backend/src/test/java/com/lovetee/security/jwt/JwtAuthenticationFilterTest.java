package com.lovetee.security.jwt;

import com.lovetee.account.Account;
import com.lovetee.account.AccountRepository;
import com.lovetee.account.service.AdminProfileService;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.security.AuthenticatedUser;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

/** The principal carries the customer profile of customers and admins (admins also shop), none for staff. */
class JwtAuthenticationFilterTest {

    private final JwtService jwtService = mock(JwtService.class);
    private final AccountRepository accountRepository = mock(AccountRepository.class);
    private final CustomerProfileRepository customerRepository = mock(CustomerProfileRepository.class);
    private final AdminProfileService adminProfileService = mock(AdminProfileService.class);
    private final JwtAuthenticationFilter filter =
            new JwtAuthenticationFilter(jwtService, accountRepository, customerRepository, adminProfileService,
                    java.time.Clock.systemUTC());

    @AfterEach
    void clear() {
        SecurityContextHolder.clearContext();
    }

    private AuthenticatedUser signIn(int accountId, String role) throws Exception {
        Account account = new Account();
        account.setAccountId(accountId);
        account.setEmail(role + "@lovetee.com");
        account.setRole(role);
        account.setStatus("active");
        when(jwtService.parseAccessToken("t" + accountId)).thenReturn(Optional.of(new JwtService.TokenSubject(accountId, role)));
        when(accountRepository.findById(accountId)).thenReturn(Optional.of(account));
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("Authorization", "Bearer t" + accountId);
        filter.doFilter(request, new MockHttpServletResponse(), new MockFilterChain());
        return (AuthenticatedUser) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
    }

    @Test
    void anAdminShopsWithTheirOwnCustomerProfile() throws Exception {
        when(adminProfileService.customerIdOf(any())).thenReturn(42L);
        AuthenticatedUser admin = signIn(1, "admin");
        assertThat(admin.customerId()).isEqualTo(42L);
        assertThat(SecurityContextHolder.getContext().getAuthentication().getAuthorities())
                .extracting(Object::toString).containsExactly("ROLE_ADMIN");
    }

    @Test
    void aCustomerKeepsTheirProfileAndStaffHaveNone() throws Exception {
        when(customerRepository.findByAccountId(5)).thenReturn(Optional.of(CustomerProfile.builder().customerId(9L).build()));
        assertThat(signIn(5, "customer").customerId()).isEqualTo(9L);
        SecurityContextHolder.clearContext();
        assertThat(signIn(3, "staff").customerId()).isNull();
        verifyNoInteractions(adminProfileService);
    }
}
