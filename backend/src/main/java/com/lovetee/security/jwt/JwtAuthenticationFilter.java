package com.lovetee.security.jwt;

import com.lovetee.account.Account;
import com.lovetee.account.AccountRepository;
import com.lovetee.account.service.AdminProfileService;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.security.Roles;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Clock;
import java.util.List;

/**
 * Reads "Authorization: Bearer <token>" and, when the token is valid, the account is still active and still has the
 * role the token was issued for and the token is not older than the last password change, puts an {@link AuthenticatedUser} into the security context. Invalid or missing
 * tokens (also those of an old role such as manager / pos_staff) are ignored here; protected endpoints then answer 401
 * through the authentication entry point, so the user signs in again.
 * Created inside SecurityConfig (not a @Component) so Spring Boot does not also register it as a plain servlet filter.
 */
@RequiredArgsConstructor
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private static final String BEARER_PREFIX = "Bearer ";

    private final JwtService jwtService;
    private final AccountRepository accountRepository;
    private final CustomerProfileRepository customerProfileRepository;
    private final AdminProfileService adminProfileService;
    private final Clock clock;

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (header != null && header.startsWith(BEARER_PREFIX)
                && SecurityContextHolder.getContext().getAuthentication() == null) {
            String token = header.substring(BEARER_PREFIX.length()).trim();
            jwtService.parseAccessToken(token).ifPresent(subject -> accountRepository.findById(subject.accountId())
                    .filter(account -> "active".equals(account.getStatus()))
                    .filter(account -> subject.validFor(account, clock.getZone()))
                    .ifPresent(account -> authenticate(account, request)));
        }
        filterChain.doFilter(request, response);
    }

    private void authenticate(Account account, HttpServletRequest request) {
        // The admin also shops as a customer: their customer profile is created on first use when missing.
        Long customerId = switch (account.getRole()) {
            case Roles.CUSTOMER -> customerProfileRepository.findByAccountId(account.getAccountId())
                    .map(CustomerProfile::getCustomerId)
                    .orElse(null);
            case Roles.ADMIN -> adminProfileService.customerIdOf(account);
            default -> null;
        };

        AuthenticatedUser principal = new AuthenticatedUser(
                account.getAccountId(), account.getEmail(), account.getRole(), customerId);

        UsernamePasswordAuthenticationToken authentication = new UsernamePasswordAuthenticationToken(
                principal, null, List.of(new SimpleGrantedAuthority(Roles.toAuthority(account.getRole()))));
        SecurityContextHolder.getContext().setAuthentication(authentication);
    }
}
