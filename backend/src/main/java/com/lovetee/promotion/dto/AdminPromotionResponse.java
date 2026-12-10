package com.lovetee.promotion.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/**
 * A campaign for the admin. state: upcoming | running | ended | off. editable: which fields may change (an ended
 * campaign none, a running one name / end / products, an upcoming one everything); deletable: not started yet.
 * products: only in the detail (null in the list).
 */
public record AdminPromotionResponse(Integer promotionId, String code, String name, Integer discountPercent,
                                     LocalDateTime startsAt, LocalDateTime endsAt, Boolean isActive, String state,
                                     String stateLabel, int productCount, boolean percentLocked, boolean startLocked,
                                     boolean readOnly, boolean deletable, LocalDateTime createdAt,
                                     LocalDateTime updatedAt, List<Item> products) {

    /** A product of the campaign: original shared price and the price with the campaign applied. */
    public record Item(Long productId, String productCode, String productName, String imageUrl, Boolean isActive,
                       BigDecimal originalPrice, BigDecimal salePrice) {
    }
}
