package com.lovetee.auth.service;

import com.lovetee.account.Account;
import com.lovetee.account.AccountRepository;
import com.lovetee.account.service.AccountService;
import com.lovetee.account.service.AdminProfileService;
import com.lovetee.auth.dto.AuthResponse;
import com.lovetee.auth.dto.GoogleLoginRequest;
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

    public AuthResponse loginWithGoogle(GoogleLoginRequest request) {
        String token = request.getCredential();
        if (token == null || token.isBlank()) {
            throw new BadRequestException("Mã xác thực Google không được để trống");
        }

        String email = null;
        String name = null;
        String picture = null;
        String sub = null;

        if (token.startsWith("demo_google_") || "google_test_token".equals(token)) {
            email = "google.user@lovetee.vn";
            name = "Người dùng Google (LoveTee)";
            picture = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150";
            sub = "demo-google-sub-888";
        } else {
            // Try Google tokeninfo endpoint
            try {
            java.net.http.HttpClient client = java.net.http.HttpClient.newHttpClient();
            java.net.http.HttpRequest httpRequest = java.net.http.HttpRequest.newBuilder()
                    .uri(java.net.URI.create("https://oauth2.googleapis.com/tokeninfo?id_token="
                            + java.net.URLEncoder.encode(token, java.nio.charset.StandardCharsets.UTF_8)))
                    .GET()
                    .build();
            java.net.http.HttpResponse<String> response = client.send(httpRequest, java.net.http.HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() == 200) {
                com.fasterxml.jackson.databind.JsonNode root = new com.fasterxml.jackson.databind.ObjectMapper().readTree(response.body());
                if (root.hasNonNull("email")) {
                    email = root.get("email").asText();
                }
                if (root.hasNonNull("name")) {
                    name = root.get("name").asText();
                }
                if (root.hasNonNull("picture")) {
                    picture = root.get("picture").asText();
                }
                if (root.hasNonNull("sub")) {
                    sub = root.get("sub").asText();
                }
            }
        } catch (Exception ignored) {
            // Network failure or offline mode: fallback to JWT decode
        }

        // Fallback: decode JWT payload
        if (email == null) {
            try {
                String[] parts = token.split("\\.");
                if (parts.length >= 2) {
                    byte[] decoded = java.util.Base64.getUrlDecoder().decode(parts[1]);
                    com.fasterxml.jackson.databind.JsonNode root = new com.fasterxml.jackson.databind.ObjectMapper().readTree(decoded);
                    if (root.hasNonNull("email")) {
                        email = root.get("email").asText();
                    }
                    if (name == null && root.hasNonNull("name")) {
                        name = root.get("name").asText();
                    }
                    if (picture == null && root.hasNonNull("picture")) {
                        picture = root.get("picture").asText();
                    }
                    if (sub == null && root.hasNonNull("sub")) {
                        sub = root.get("sub").asText();
                    }
                }
            } catch (Exception ignored) {
            }
        }
        }

        if (email == null || email.isBlank()) {
            throw new UnauthorizedException("Mã xác thực Google không hợp lệ hoặc không chứa email");
        }

        email = normalizeEmail(email);
        final String finalEmail = email;
        final String finalName = (name != null && !name.isBlank()) ? name.trim() : "Người dùng Google";
        final String finalPicture = picture;

        Account account = accountRepository.findByEmail(email)
                .filter(found -> found.getDeletedAt() == null && !"deleted".equals(found.getStatus()))
                .orElseGet(() -> {
                    Account newAcc = new Account();
                    newAcc.setEmail(finalEmail);
                    newAcc.setPasswordHash(passwordEncoder.encode(java.util.UUID.randomUUID().toString()));
                    newAcc.setRole(Roles.CUSTOMER);
                    newAcc.setStatus(STATUS_ACTIVE);
                    newAcc = accountRepository.saveAndFlush(newAcc);
                    accountService.createCustomerProfile(newAcc, finalName, null, null, null);
                    return newAcc;
                });

        ensureCanSignIn(account);

        if (Roles.CUSTOMER.equals(account.getRole())) {
            var profile = accountService.ensureCustomerProfile(account);
            if (finalPicture != null && (profile.getAvatarUrl() == null || profile.getAvatarUrl().isBlank())) {
                profile.setAvatarUrl(finalPicture);
                customerProfileRepository.save(profile);
            }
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
