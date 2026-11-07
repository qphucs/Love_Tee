package com.lovetee.shop;

import java.time.LocalDateTime;

/** Public information of the shop: footer of the site, receipts, POS app. */
public record StoreInfo(String storeName, String phone, String email, String address, String receiptFooter,
                        LocalDateTime updatedAt) {

    static StoreInfo of(StoreSettings settings) {
        return new StoreInfo(settings.getStoreName(), settings.getPhone(), settings.getEmail(), settings.getAddress(),
                settings.getReceiptFooter(), settings.getUpdatedAt());
    }
}
