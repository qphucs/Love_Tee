package com.lovetee.security.jwt;

import com.lovetee.account.Account;
import com.lovetee.account.AccountRepository;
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
import java.util.List;

/**
 * Reads "Authorization: Bearer <token>" and, when the token is valid and the account is still active,
 * puts an {@link AuthenticatedUser} into the security context. Invalid or missing tokens are ignored here;
 * protected endpoints then answer 401 through the authentication entry point.
 * Created inside SecurityConfig (not a @Component) so Spring Boot does not also register it as a plain servlet filter.
 */
@RequiredArgsConstructor
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private static final String BEARER_PREFIX = "Bearer ";

    private final JwtService jwtService;
    private final AccountRepository accountRepository;
    private final CustomerProfileRepository customerProfileRepository;

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (header != null && header.startsWith(BEARER_PREFIX)
                && SecurityContextHolder.getContext().getAuthentication() == null) {
            String token = header.substring(BEARER_PREFIX.length()).trim();
            jwtService.parseAccessToken(token)
                    .flatMap(accountRepository::findById)
                    .filter(account -> "active".equals(account.getStatus()))
                    .ifPresent(account -> authenticate(account, request));
        }
        filterChain.doFilter(request, response);
    }

    private void authenticate(Account account, HttpServletRequest request) {
        Long customerId = Roles.CUSTOMER.equals(account.getRole())
                ? customerProfileRepository.findByAccountId(account.getAccountId())
                        .map(CustomerProfile::getCustomerId)
                        .orElse(null)
                : null;

        AuthenticatedUser principal = new AuthenticatedUser(
                account.getAccountId(), account.getEmail(), account.getRole(), customerId);

        UsernamePasswordAuthenticationToken authentication = new UsernamePasswordAuthenticationToken(
                principal, null, List.of(new SimpleGrantedAuthority(Roles.toAuthority(account.getRole()))));
        SecurityContextHolder.getContext().setAuthentication(authentication);
    }
}
