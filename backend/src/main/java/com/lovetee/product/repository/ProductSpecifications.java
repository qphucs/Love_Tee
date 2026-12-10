package com.lovetee.product.repository;

import com.lovetee.common.search.KeywordSearch;
import com.lovetee.product.dto.ProductSearchCriteria;
import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.promotion.entity.Promotion;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public final class ProductSpecifications {

    private ProductSpecifications() {
    }

    /**
     * @param shopView true for the public shop (active products only, "status" ignored);
     *                 false for the admin list (status filter honoured, inactive products included).
     */
    public static Specification<Product> matching(ProductSearchCriteria criteria, boolean shopView) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            // Soft-deleted rows (deleted_at set) are never listed.
            predicates.add(cb.isNull(root.get("deletedAt")));
            // gift items (voucher gifts, 0 ₫) are managed on their own page and never sold
            predicates.add(cb.isFalse(root.get("isGift")));

            if (shopView) {
                predicates.add(cb.isTrue(root.get("isActive")));
                // Products of a hidden category are hidden from the shop as well.
                predicates.add(cb.isTrue(root.get("category").get("isActive")));
            } else if ("active".equalsIgnoreCase(criteria.getStatus())) {
                predicates.add(cb.isTrue(root.get("isActive")));
            } else if ("inactive".equalsIgnoreCase(criteria.getStatus())) {
                predicates.add(cb.isFalse(root.get("isActive")));
            }

            if (hasText(criteria.getKeyword())) {
                predicates.add(KeywordSearch.anyContains(cb, criteria.getKeyword(),
                        root.get("productName"), root.get("slug"), root.get("productCode")));
            }
            if (criteria.getCategoryIds() != null) {
                // a category also shows the products of its sub-categories
                predicates.add(root.get("categoryId").in(criteria.getCategoryIds().stream().map(Integer::longValue).toList()));
            } else if (criteria.getCategoryId() != null) {
                predicates.add(cb.equal(root.get("categoryId"), criteria.getCategoryId().longValue()));
            }
            if (isPairCollection(criteria)) {
                predicates.add(cb.isTrue(root.get("allowPair")));
            }
            // price filter and sort on the price shown now (sale applied; per pair in the pair collection)
            Expression<BigDecimal> shownPrice = shownPrice(root, query, cb, criteria);
            if (criteria.getMinPrice() != null) {
                predicates.add(cb.greaterThanOrEqualTo(shownPrice, criteria.getMinPrice()));
            }
            if (criteria.getMaxPrice() != null) {
                predicates.add(cb.lessThanOrEqualTo(shownPrice, criteria.getMaxPrice()));
            }
            if (criteria.getAllowCustomization() != null) {
                predicates.add(cb.equal(root.get("allowCustomization"), criteria.getAllowCustomization()));
            }
            // the shop only lists what can be bought: at least one variant on sale (matching the size / colour filter)
            if (shopView || hasText(criteria.getSize()) || hasText(criteria.getColor()) || hasText(criteria.getGender())) {
                predicates.add(cb.exists(activeVariantMatching(criteria, root, query.subquery(Long.class), cb)));
            }
            boolean priceSort = "price_asc".equals(criteria.getSort()) || "price_desc".equals(criteria.getSort());
            if (priceSort && query.getResultType() != Long.class && query.getResultType() != long.class) {
                query.orderBy("price_asc".equals(criteria.getSort()) ? cb.asc(shownPrice) : cb.desc(shownPrice),
                        cb.desc(root.get("createdAt")));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    /** Sort of the page request; a price sort is done by {@link #matching} on the price shown now. */
    public static Sort sortOf(String sort) {
        if (sort == null) {
            return Sort.by(Sort.Direction.DESC, "createdAt");
        }
        return switch (sort) {
            case "price_asc", "price_desc" -> Sort.unsorted();
            case "name_asc" -> Sort.by(Sort.Direction.ASC, "productName");
            default -> Sort.by(Sort.Direction.DESC, "createdAt");
        };
    }

    private static boolean isPairCollection(ProductSearchCriteria criteria) {
        return "pair".equalsIgnoreCase(criteria.getCollection());
    }

    /**
     * Price shown now at the shared price (same rule as ProductPricing): the shared price less the percentage of the
     * sale campaign running for the product; in the pair collection the lower of the pair sale price (while its window
     * is open) and 2 x the shared price less that percentage. Used to filter and sort (not rounded to 1.000 ₫).
     */
    private static Expression<BigDecimal> shownPrice(Root<Product> root, CriteriaQuery<?> query, CriteriaBuilder cb,
                                                     ProductSearchCriteria criteria) {
        LocalDateTime now = criteria.getNow() != null ? criteria.getNow() : LocalDateTime.now();
        Expression<BigDecimal> base = root.get("priceBase");
        Expression<Integer> percent = cb.coalesce(runningPercent(root, query, cb, now), 0);
        Expression<Number> keep = cb.quot(cb.diff(cb.literal(100), percent), cb.literal(100.0));
        if (isPairCollection(criteria)) {
            Expression<BigDecimal> twoShirts = cb.prod(base, BigDecimal.TWO);
            Expression<BigDecimal> campaignPair = cb.toBigDecimal(cb.prod(twoShirts, keep));
            Expression<BigDecimal> pairPrice = root.get("pairPrice");
            Predicate active = cb.and(cb.isNotNull(pairPrice), cb.greaterThan(pairPrice, BigDecimal.ZERO),
                    cb.lessThan(pairPrice, twoShirts),
                    open(root, cb, "pairSaleStartsAt", "pairSaleEndsAt", now));
            return cb.<BigDecimal>selectCase()
                    .when(cb.and(active, cb.lessThan(pairPrice, campaignPair)), pairPrice)
                    .otherwise(campaignPair);
        }
        return cb.toBigDecimal(cb.prod(base, keep));
    }

    /** Biggest percentage of the enabled campaigns running at now for the product (NULL when none). */
    private static Subquery<Integer> runningPercent(Root<Product> root, CriteriaQuery<?> query, CriteriaBuilder cb,
                                                    LocalDateTime now) {
        Subquery<Integer> subquery = query.subquery(Integer.class);
        Root<Promotion> promotion = subquery.from(Promotion.class);
        Join<Promotion, Long> productId = promotion.join("productIds");
        subquery.select(cb.max(promotion.get("discountPercent")))
                .where(cb.equal(productId, root.get("productId")),
                        cb.isTrue(promotion.get("isActive")),
                        cb.lessThanOrEqualTo(promotion.get("startsAt"), now),
                        cb.greaterThan(promotion.get("endsAt"), now));
        return subquery;
    }

    private static Predicate open(Root<Product> root, CriteriaBuilder cb, String startField, String endField, LocalDateTime now) {
        Expression<LocalDateTime> startsAt = root.get(startField);
        Expression<LocalDateTime> endsAt = root.get(endField);
        return cb.and(cb.or(cb.isNull(startsAt), cb.lessThanOrEqualTo(startsAt, now)),
                cb.or(cb.isNull(endsAt), cb.greaterThan(endsAt, now)));
    }

    private static Subquery<Long> activeVariantMatching(ProductSearchCriteria criteria, Root<Product> product,
                                                        Subquery<Long> subquery, CriteriaBuilder cb) {
        Root<ProductVariant> variant = subquery.from(ProductVariant.class);
        List<Predicate> predicates = new ArrayList<>();
        predicates.add(cb.equal(variant.get("product"), product));
        predicates.add(cb.isTrue(variant.get("isActive")));
        if (hasText(criteria.getSize())) {
            predicates.add(cb.equal(cb.lower(variant.get("size")), criteria.getSize().trim().toLowerCase(Locale.ROOT)));
        }
        if (hasText(criteria.getColor())) {
            predicates.add(cb.equal(cb.lower(variant.get("color")), criteria.getColor().trim().toLowerCase(Locale.ROOT)));
        }
        if (hasText(criteria.getGender())) {
            predicates.add(cb.equal(variant.get("gender"), criteria.getGender().trim().toLowerCase(Locale.ROOT)));
        }
        return subquery.select(variant.get("variantId")).where(predicates.toArray(Predicate[]::new));
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }
}
