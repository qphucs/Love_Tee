package com.lovetee.shop;

import java.time.LocalDateTime;

/** Admin view of the shop settings: the public information plus the bank account receiving top-ups (full number). */
public record StoreSettingsView(String storeName, String phone, String email, String address, String receiptFooter,
                                String bankCode, String bankName, String bankAccountNumber, String bankAccountHolder,
                                LocalDateTime updatedAt) {

    static StoreSettingsView of(StoreSettings settings) {
        return new StoreSettingsView(settings.getStoreName(), settings.getPhone(), settings.getEmail(),
                settings.getAddress(), settings.getReceiptFooter(), settings.getBankCode(), settings.getBankName(),
                settings.getBankAccountNumber(), settings.getBankAccountHolder(), settings.getUpdatedAt());
    }
}
