package com.lovetee.account.service;

import com.lovetee.account.Account;
import com.lovetee.account.AccountRepository;
import com.lovetee.account.dto.ChangePasswordRequest;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.myaccount.service.LoveIdService;
import com.lovetee.staff.StaffProfileRepository;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.time.Clock;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class SetPasswordTest {

    private static final BCryptPasswordEncoder ENCODER = new BCryptPasswordEncoder(4);

    private final AccountRepository accounts = mock(AccountRepository.class);
    private final AccountService service = new AccountService(accounts, mock(CustomerProfileRepository.class),
            mock(StaffProfileRepository.class), ENCODER, mock(LoveIdService.class), Clock.systemDefaultZone());

    private Account account(boolean hasPassword) {
        Account account = new Account();
        account.setAccountId(5);
        account.setHasPassword(hasPassword);
        account.setPasswordHash(ENCODER.encode("matkhau123"));
        when(accounts.findById(5)).thenReturn(Optional.of(account));
        return account;
    }

    private static ChangePasswordRequest request(String oldPassword, String newPassword) {
        ChangePasswordRequest request = new ChangePasswordRequest();
        request.setOldPassword(oldPassword);
        request.setNewPassword(newPassword);
        return request;
    }

    @Test
    void aGoogleAccountSetsItsFirstPasswordWithoutAnOldOne() {
        Account account = account(false);

        service.changePassword(5, request(null, "moi12345"));

        assertThat(account.isHasPassword()).isTrue();
        assertThat(ENCODER.matches("moi12345", account.getPasswordHash())).isTrue();
    }

    @Test
    void anAccountWithAPasswordStillNeedsTheOldOne() {
        Account account = account(true);

        assertThatThrownBy(() -> service.changePassword(5, request(" ", "moi12345")))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("mật khẩu hiện tại");
        assertThatThrownBy(() -> service.changePassword(5, request("sai12345", "moi12345")))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("không đúng");

        service.changePassword(5, request("matkhau123", "moi12345"));
        assertThat(ENCODER.matches("moi12345", account.getPasswordHash())).isTrue();
    }
}
