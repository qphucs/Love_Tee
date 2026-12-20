package com.lovetee.wallet.service;

import com.lovetee.wallet.entity.WalletTransactionType;

import java.util.Map;

/** Vietnamese labels of the wallet statuses and payment methods. */
public final class WalletLabels {

    private static final Map<String, String> TOPUP = Map.of(
            "pending", "Chờ chuyển khoản",
            "completed", "Đã cộng vào ví",
            "expired", "Hết hạn",
            "cancelled", "Đã huỷ",
            "mismatch", "Sai số tiền – chờ shop kiểm tra");

    private static final Map<String, String> WITHDRAWAL = Map.of(
            "pending", "Chờ xử lý",
            "approved", "Đã duyệt – đang chuyển",
            "completed", "Đã chuyển khoản",
            "rejected", "Bị từ chối – đã hoàn ví",
            "cancelled", "Đã huỷ – đã hoàn ví");

    private static final Map<String, String> BANK = Map.of(
            "pending_verification", "Chờ xác minh",
            "verified", "Đã xác minh",
            "rejected", "Xác minh thất bại");

    private static final Map<String, String> METHOD = Map.of(
            "cod", "Tiền mặt khi nhận hàng",
            "cash", "Tiền mặt tại quầy",
            "bank_transfer", "Chuyển khoản",
            "vnpay", "VNPay",
            "momo", "MoMo",
            "card_pos", "Quẹt thẻ",
            "wallet", "Ví LoveTee");

    private static final Map<String, String> TRANSFER_RESOLUTION = Map.of(
            "wallet", "Đã cộng vào ví khách",
            "bank", "Đã chuyển trả về ngân hàng",
            "note", "Đã ghi nhận");

    private WalletLabels() {
    }

    public static String topup(String status) {
        return TOPUP.getOrDefault(status, status);
    }

    public static String withdrawal(String status) {
        return WITHDRAWAL.getOrDefault(status, status);
    }

    public static String bankAccount(String status) {
        return BANK.getOrDefault(status, status);
    }

    public static String method(String method) {
        return METHOD.getOrDefault(method, method);
    }

    public static String transferResolution(String resolution) {
        return resolution == null ? null : TRANSFER_RESOLUTION.getOrDefault(resolution, resolution);
    }

    public static String transaction(String type) {
        return WalletTransactionType.fromCode(type).map(WalletTransactionType::getLabel).orElse(type);
    }
}
