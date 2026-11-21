package com.lovetee.wallet.bank;

import com.lovetee.wallet.entity.CustomerBankAccount;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

/**
 * Demo: no bank is asked; the account stays "Chờ xác minh" until the demo button or the admin decides.
 * TODO: thay bằng tra cứu tên chủ tài khoản qua cổng thanh toán khi tích hợp (vd. SePay / NAPAS).
 */
@Slf4j
@Component
public class DemoBankAccountVerifier implements BankAccountVerifier {

    @Override
    public void requestVerification(CustomerBankAccount account) {
        log.info("Bank account #{} of customer {} waits for verification (demo)", account.getBankAccountId(),
                account.getCustomerId());
    }
}
