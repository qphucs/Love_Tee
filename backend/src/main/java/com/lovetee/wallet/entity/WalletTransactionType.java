package com.lovetee.wallet.entity;

import java.util.Arrays;
import java.util.Optional;

/** wallet_transactions.type (CK_wallet_transactions_type) and the reference each one points to. */
public enum WalletTransactionType {
    TOPUP("topup", "Nạp tiền", "topup"),
    WITHDRAW("withdraw", "Rút tiền", "withdrawal"),
    WITHDRAW_REVERSAL("withdraw_reversal", "Hoàn tiền rút", "withdrawal"),
    PAYMENT_OUT("payment_out", "Thanh toán đơn hàng", "invoice"),
    PAYMENT_REVERSAL("payment_reversal", "Hoàn tiền đơn huỷ", "invoice"),
    REFUND_IN("refund_in", "Shop hoàn tiền", "invoice"),
    ADMIN_ADJUST("admin_adjust", "Điều chỉnh", "adjust");

    private final String code;
    private final String label;
    private final String referenceType;

    WalletTransactionType(String code, String label, String referenceType) {
        this.code = code;
        this.label = label;
        this.referenceType = referenceType;
    }

    public String getCode() {
        return code;
    }

    public String getLabel() {
        return label;
    }

    public String getReferenceType() {
        return referenceType;
    }

    public static Optional<WalletTransactionType> fromCode(String code) {
        return Arrays.stream(values()).filter(type -> type.code.equals(code)).findFirst();
    }
}
