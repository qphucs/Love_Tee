package com.lovetee.myaccount.service;

import com.lovetee.account.Account;
import com.lovetee.account.AccountRepository;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.FieldErrorResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Sensitive changes (email, phone, ID LoveTee, bank accounts, withdrawals) ask for the current password again, even
 * with a valid session: a phone left unlocked is not enough to take over the account.
 */
@Component
@RequiredArgsConstructor
public class PasswordConfirmation {

    public static final String FIELD = "currentPassword";
    static final String WRONG = "Mật khẩu hiện tại không đúng";
    static final String NO_PASSWORD = "Bạn đăng nhập bằng Google và chưa có mật khẩu: hãy đặt mật khẩu ở mục Đổi mật khẩu trước";

    private final AccountRepository accountRepository;
    private final PasswordEncoder passwordEncoder;

    /** The account, after checking the password typed again (400 on the field currentPassword otherwise). */
    public Account verify(Integer accountId, String rawPassword) {
        Account account = accountRepository.findById(accountId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài khoản"));
        if (!account.isHasPassword()) {
            throw new BadRequestException(NO_PASSWORD, List.of(new FieldErrorResponse(FIELD, NO_PASSWORD)));
        }
        if (rawPassword == null || rawPassword.isEmpty() || !passwordEncoder.matches(rawPassword, account.getPasswordHash())) {
            throw new BadRequestException(WRONG, List.of(new FieldErrorResponse(FIELD, WRONG)));
        }
        return account;
    }
}
