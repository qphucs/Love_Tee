package com.lovetee.auth.service;

import com.lovetee.account.Account;
import com.lovetee.account.AccountRepository;
import com.lovetee.account.dto.CurrentUserResponse;
import com.lovetee.account.service.AccountService;
import com.lovetee.account.service.AdminProfileService;
import com.lovetee.auth.dto.AuthResponse;
import com.lovetee.auth.dto.LoginRequest;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ForbiddenException;
import com.lovetee.common.exception.UnauthorizedException;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.security.jwt.JwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.*;

class GoogleLoginTest {

    private static final BCryptPasswordEncoder ENCODER = new BCryptPasswordEncoder(4);

    private final AccountRepository accounts = mock(AccountRepository.class);
    private final CustomerProfileRepository profiles = mock(CustomerProfileRepository.class);
    private final AccountService accountService = mock(AccountService.class);
    private final GoogleIdentityVerifier google = mock(GoogleIdentityVerifier.class);
    private AuthService service;

    @BeforeEach
    void setUp() {
        service = new AuthService(accounts, profiles, accountService, mock(AdminProfileService.class),
                mock(JwtService.class), ENCODER, Clock.systemDefaultZone(), google);
        when(google.enabled()).thenReturn(true);
        when(accounts.findByGoogleSub(anyString())).thenReturn(Optional.empty());
        when(accounts.findByEmail(anyString())).thenReturn(Optional.empty());
        when(accounts.saveAndFlush(any())).thenAnswer(i -> {
            Account account = i.getArgument(0);
            account.setAccountId(500);
            return account;
        });
        when(accounts.save(any())).thenAnswer(i -> i.getArgument(0));
        when(accountService.createCustomerProfile(any(), anyString(), isNull(), isNull(), isNull()))
                .thenAnswer(i -> CustomerProfile.builder().customerId(900L).fullName(i.getArgument(1)).build());
        when(accountService.toCurrentUser(any())).thenReturn(new CurrentUserResponse());
    }

    private void googleSays(String sub, String email, boolean verified) {
        when(google.verify("token")).thenReturn(new GoogleIdentityVerifier.GoogleUser(sub, email, verified,
                "Lê Thu Hà", "https://lh3.googleusercontent.com/a/photo"));
    }

    private static Account account(int id, String email, String role) {
        Account account = new Account();
        account.setAccountId(id);
        account.setEmail(email);
        account.setRole(role);
        account.setStatus("active");
        account.setPasswordHash(ENCODER.encode("matkhau123"));
        return account;
    }

    @Test
    void aNewGoogleUserGetsACustomerAccountWithoutPasswordNorPhone() {
        googleSays("g-1", "Thu.Ha@Gmail.com", true);

        AuthResponse auth = service.loginWithGoogle("token");

        assertThat(auth).isNotNull();
        ArgumentCaptor<Account> created = ArgumentCaptor.forClass(Account.class);
        verify(accounts).saveAndFlush(created.capture());
        Account account = created.getValue();
        assertThat(account.getEmail()).isEqualTo("thu.ha@gmail.com");
        assertThat(account.getGoogleSub()).isEqualTo("g-1");
        assertThat(account.isHasPassword()).isFalse();
        assertThat(account.getRole()).isEqualTo("customer");
        assertThat(ENCODER.matches("matkhau123", account.getPasswordHash())).isFalse();
        ArgumentCaptor<CustomerProfile> profile = ArgumentCaptor.forClass(CustomerProfile.class);
        verify(accountService).createCustomerProfile(eq(account), eq("Lê Thu Hà"), isNull(), isNull(), isNull());
        verify(profiles).save(profile.capture());
        assertThat(profile.getValue().getAvatarUrl()).startsWith("https://lh3.googleusercontent.com/");
    }

    @Test
    void aCustomerWithTheSameEmailIsLinkedAndKeepsTheirPassword() {
        googleSays("g-2", "khoa@gmail.com", true);
        Account existing = account(5, "khoa@gmail.com", "customer");
        when(accounts.findByEmail("khoa@gmail.com")).thenReturn(Optional.of(existing));

        service.loginWithGoogle("token");

        assertThat(existing.getGoogleSub()).isEqualTo("g-2");
        assertThat(existing.isHasPassword()).isTrue();
        verify(accounts, never()).saveAndFlush(any());
        verify(accountService).ensureCustomerProfile(existing);
    }

    @Test
    void aLinkedAccountSignsInByItsGoogleIdEvenAfterChangingEmail() {
        googleSays("g-3", "old@gmail.com", true);
        Account linked = account(6, "new@lovetee.vn", "customer");
        linked.setGoogleSub("g-3");
        when(accounts.findByGoogleSub("g-3")).thenReturn(Optional.of(linked));

        service.loginWithGoogle("token");

        verify(accounts, never()).saveAndFlush(any());
        verify(accountService).toCurrentUser(linked);
    }

    @Test
    void staffAndAdminAccountsCannotUseGoogle() {
        googleSays("g-4", "admin@lovetee.com", true);
        Account admin = account(1, "admin@lovetee.com", "admin");
        when(accounts.findByEmail("admin@lovetee.com")).thenReturn(Optional.of(admin));

        assertThatThrownBy(() -> service.loginWithGoogle("token"))
                .isInstanceOf(ForbiddenException.class).hasMessageContaining("nhân viên");
        assertThat(admin.getGoogleSub()).isNull();
    }

    @Test
    void aBlockedOrDeletedCustomerStaysOut() {
        googleSays("g-5", "blocked@gmail.com", true);
        Account blocked = account(7, "blocked@gmail.com", "customer");
        blocked.setStatus("blocked");
        when(accounts.findByEmail("blocked@gmail.com")).thenReturn(Optional.of(blocked));
        assertThatThrownBy(() -> service.loginWithGoogle("token")).isInstanceOf(ForbiddenException.class);

        googleSays("g-6", "gone@gmail.com", true);
        Account deleted = account(8, "gone@gmail.com", "customer");
        deleted.setDeletedAt(LocalDateTime.now());
        when(accounts.findByEmail("gone@gmail.com")).thenReturn(Optional.of(deleted));
        assertThatThrownBy(() -> service.loginWithGoogle("token")).isInstanceOf(ForbiddenException.class);
    }

    @Test
    void anUnverifiedEmailOrAnotherGoogleAccountOnTheEmailIsRefused() {
        googleSays("g-7", "x@gmail.com", false);
        assertThatThrownBy(() -> service.loginWithGoogle("token"))
                .isInstanceOf(UnauthorizedException.class).hasMessageContaining("chưa được xác minh");

        googleSays("g-8", "khoa@gmail.com", true);
        Account linkedElsewhere = account(5, "khoa@gmail.com", "customer");
        linkedElsewhere.setGoogleSub("g-other");
        when(accounts.findByEmail("khoa@gmail.com")).thenReturn(Optional.of(linkedElsewhere));
        assertThatThrownBy(() -> service.loginWithGoogle("token"))
                .isInstanceOf(ForbiddenException.class).hasMessageContaining("tài khoản Google khác");
    }

    @Test
    void anInvalidTokenOrGoogleTurnedOffIsRefused() {
        when(google.verify("token")).thenThrow(new UnauthorizedException("Đăng nhập Google không hợp lệ"));
        assertThatThrownBy(() -> service.loginWithGoogle("token")).isInstanceOf(UnauthorizedException.class);

        when(google.enabled()).thenReturn(false);
        assertThatThrownBy(() -> service.loginWithGoogle("token"))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("chưa bật");
    }

    @Test
    void aGoogleAccountWithoutPasswordCannotUseThePasswordForm() {
        Account googleOnly = account(9, "g@gmail.com", "customer");
        googleOnly.setHasPassword(false);
        when(accounts.findByEmail("g@gmail.com")).thenReturn(Optional.of(googleOnly));
        LoginRequest request = new LoginRequest();
        request.setEmail("g@gmail.com");
        request.setPassword("matkhau123");

        assertThatThrownBy(() -> service.login(request))
                .isInstanceOf(UnauthorizedException.class).hasMessageContaining("Tiếp tục với Google");
    }

    @Test
    void verifierWithoutClientIdIsOff() {
        GoogleIdentityVerifier off = new GoogleIdentityVerifier("  ");
        assertThat(off.enabled()).isFalse();
        assertThat(off.clientId()).isEmpty();
        assertThat(new GoogleIdentityVerifier("123.apps.googleusercontent.com").enabled()).isTrue();
    }

    @Test
    void aForgedTokenIsRefusedByTheRealVerifier() {
        GoogleIdentityVerifier real = new GoogleIdentityVerifier("123.apps.googleusercontent.com");
        assertThatThrownBy(() -> real.verify("eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl"))
                .isInstanceOf(UnauthorizedException.class);
    }
}
