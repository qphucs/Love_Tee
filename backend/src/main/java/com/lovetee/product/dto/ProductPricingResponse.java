package com.lovetee.product.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * Prices of a product right now (see ProductPricing), for the single and the pair collection.
 * Ranges describe the variants on sale; the pair prices are those of the cheapest pair (two of the cheapest variant).
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ProductPricingResponse {
    /** Single shirt: original price range (without sale). */
    private BigDecimal originalMinPrice;
    private BigDecimal originalMaxPrice;
    /** Single shirt: price range now (sale price when the sale is on). */
    private BigDecimal minPrice;
    private BigDecimal maxPrice;
    /** A sale campaign ("Chương trình giảm giá") applies now. */
    private Boolean saleActive;
    /** Percentage off of the single shirt at the shared price (0 when no campaign applies). */
    private Integer discountPercent;
    /** Single shirt at the shared price with the campaign applied (null when no campaign applies). */
    private BigDecimal salePrice;
    /** Not used any more (campaigns have their own window); kept for older clients. */
    private LocalDateTime saleStartsAt;
    /** End of the running campaign (excluded). */
    private LocalDateTime saleEndsAt;
    /** The running campaign: id, code KM000001, name and percentage off (null when none). */
    private Integer promotionId;
    private String promotionCode;
    private String promotionName;
    private Integer promotionPercent;

    /** The product is also sold as a pair (2 shirts, each with its own size and colour). */
    private Boolean allowPair;
    /** Cheapest pair: original price (two original prices) and price now. */
    private BigDecimal pairOriginalPrice;
    private BigDecimal pairPrice;
    /** The pair sale applies now. */
    private Boolean pairSaleActive;
    private Integer pairDiscountPercent;
    /** Settings of the pair sale (price of a pair of two shirts at the shared price). */
    private BigDecimal pairSalePrice;
    private LocalDateTime pairSaleStartsAt;
    private LocalDateTime pairSaleEndsAt;
}
