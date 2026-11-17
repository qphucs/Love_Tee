package com.lovetee.auth.service;

import com.lovetee.account.Account;
import com.lovetee.account.AccountRepository;
import com.lovetee.account.service.AccountService;
import com.lovetee.account.service.AdminProfileService;
import com.lovetee.auth.dto.AuthResponse;
import com.lovetee.auth.dto.LoginRequest;
import com.lovetee.auth.dto.RefreshTokenRequest;
import com.lovetee.auth.dto.RegisterRequest;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ForbiddenException;
import com.lovetee.common.exception.UnauthorizedException;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.security.Roles;
import com.lovetee.security.jwt.JwtService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.util.Locale;

@Service
@RequiredArgsConstructor
@Transactional
public class AuthService {

    private static final String STATUS_ACTIVE = "active";
    private static final String STATUS_BLOCKED = "blocked";
    private static final String INVALID_CREDENTIALS = "Email hoặc mật khẩu không đúng";

    private final AccountRepository accountRepository;
    private final CustomerProfileRepository customerProfileRepository;
    private final AccountService accountService;
    private final AdminProfileService adminProfileService;
    private final JwtService jwtService;
    private final PasswordEncoder passwordEncoder;
    private final Clock clock;

    /** Creates a customer account + customer profile and signs the new customer in. */
    public AuthResponse register(RegisterRequest request) {
        String email = normalizeEmail(request.getEmail());
        String phone = request.getPhone().trim();

        if (accountRepository.existsByEmail(email) || customerProfileRepository.existsByEmail(email)) {
            throw new BadRequestException("Email đã được sử dụng");
        }
        if (customerProfileRepository.existsByPhone(phone)) {
            throw new BadRequestException("Số điện thoại đã được sử dụng");
        }

        Account account = new Account();
        account.setEmail(email);
        account.setPasswordHash(passwordEncoder.encode(request.getPassword()));
        account.setRole(Roles.CUSTOMER);
        account.setStatus(STATUS_ACTIVE);
        account = accountRepository.saveAndFlush(account);

        accountService.createCustomerProfile(account, request.getFullName().trim(), phone,
                request.getGender(), request.getDob());

        return buildAuthResponse(account);
    }

    public AuthResponse login(LoginRequest request) {
        Account account = accountRepository.findByEmail(normalizeEmail(request.getEmail()))
                .filter(found -> found.getDeletedAt() == null && !"deleted".equals(found.getStatus()))
                .orElseThrow(() -> new UnauthorizedException(INVALID_CREDENTIALS));

        if (!passwordEncoder.matches(request.getPassword(), account.getPasswordHash())) {
            throw new UnauthorizedException(INVALID_CREDENTIALS);
        }
        ensureCanSignIn(account);

        if (Roles.CUSTOMER.equals(account.getRole())) {
            accountService.ensureCustomerProfile(account);
        } else if (Roles.ADMIN.equals(account.getRole())) {
            adminProfileService.ensureProfiles(account);
        }
        return buildAuthResponse(account);
    }

    public AuthResponse refreshToken(RefreshTokenRequest request) {
        // a refresh token of an old role (e.g. issued before migration 004) cannot renew the session
        Account account = jwtService.parseRefreshToken(request.getRefreshToken())
                .flatMap(subject -> accountRepository.findById(subject.accountId())
                        .filter(found -> subject.validFor(found, clock.getZone())))
                .orElseThrow(() -> new UnauthorizedException("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại"));
        ensureCanSignIn(account);
        return buildAuthResponse(account);
    }

    private void ensureCanSignIn(Account account) {
        if (STATUS_BLOCKED.equals(account.getStatus())) {
            throw new ForbiddenException("Tài khoản đã bị khóa, vui lòng liên hệ cửa hàng");
        }
        if (!STATUS_ACTIVE.equals(account.getStatus())) {
            throw new ForbiddenException("Tài khoản chưa được kích hoạt");
        }
    }

    private AuthResponse buildAuthResponse(Account account) {
        return AuthResponse.builder()
                .accessToken(jwtService.generateAccessToken(account.getAccountId(), account.getRole()))
                .refreshToken(jwtService.generateRefreshToken(account.getAccountId(), account.getRole()))
                .tokenType("Bearer")
                .expiresIn(jwtService.getAccessTokenExpirationMs())
                .user(accountService.toCurrentUser(account))
                .build();
    }

    private static String normalizeEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
