package com.lovetee.wallet.bank;

import com.lovetee.wallet.entity.CustomerBankAccount;

/**
 * Checks that a linked bank account exists and belongs to the customer (name enquiry with the bank, through a payment
 * provider). Only verified accounts receive withdrawals. The demo implementation leaves the account waiting; the
 * customer presses "Giả lập xác minh thành công" (outside prod) or the admin verifies it by hand.
 */
public interface BankAccountVerifier {

    /** Called right after the account is linked (status pending_verification). */
    void requestVerification(CustomerBankAccount account);
}
