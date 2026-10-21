package com.lovetee.wallet.service;

import java.math.BigDecimal;

/** Limits of Ví LoveTee (VND), shown next to the inputs by GET /me/wallet. */
public final class WalletRules {

    public static final BigDecimal TOPUP_MIN = BigDecimal.valueOf(10_000);
    public static final BigDecimal TOPUP_MAX = BigDecimal.valueOf(50_000_000);
    public static final BigDecimal STEP = BigDecimal.valueOf(1_000);
    public static final int MAX_PENDING_TOPUPS = 3;

    public static final BigDecimal WITHDRAW_MIN = BigDecimal.valueOf(50_000);
    public static final int WITHDRAW_DAILY_COUNT = 3;
    public static final BigDecimal WITHDRAW_DAILY_AMOUNT = BigDecimal.valueOf(20_000_000);
    public static final BigDecimal WITHDRAW_FEE = BigDecimal.ZERO;

    public static final int MAX_BANK_ACCOUNTS = 5;

    private WalletRules() {
    }

    /** Whole thousands of VND. */
    public static boolean isMultipleOfStep(BigDecimal amount) {
        return amount.remainder(STEP).signum() == 0;
    }
}
