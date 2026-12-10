package com.lovetee.voucher.dto.response;

/**
 * The gift of a gift voucher: variant, name and image of the gift item, how many come with an order and how many can
 * still be promised (stock - pending online orders; 0 when the gift item is switched off).
 */
public record VoucherGiftResponse(Integer variantId, Long productId, String name, String sku, String imageUrl,
                                  int quantity, int available) {
}
