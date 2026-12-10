package com.lovetee.product.service;

import java.time.LocalDateTime;
import java.util.Optional;

/**
 * The sale campaign ("Chương trình giảm giá") running now for a product, as seen by {@link ProductPricing}.
 * Implemented by the promotion module; {@link #NONE} prices every product without a campaign.
 */
@FunctionalInterface
public interface PromotionLookup {

    /** A running campaign: percentage off (1-90) of the original price, before vouchers. */
    record RunningPromotion(Integer promotionId, String code, String name, int percent, LocalDateTime endsAt) {
    }

    Optional<RunningPromotion> runningFor(Long productId);

    PromotionLookup NONE = productId -> Optional.empty();
}
