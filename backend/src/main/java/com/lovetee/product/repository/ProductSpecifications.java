package com.lovetee.product.repository;

import com.lovetee.product.dto.ProductSearchCriteria;
import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductVariant;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;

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
                String pattern = "%" + criteria.getKeyword().trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("productName")), pattern),
                        cb.like(cb.lower(root.get("slug")), pattern),
                        cb.like(cb.lower(root.get("productCode")), pattern)));
            }
            if (criteria.getCategoryIds() != null) {
                // a category also shows the products of its sub-categories
                predicates.add(root.get("categoryId").in(criteria.getCategoryIds().stream().map(Integer::longValue).toList()));
            } else if (criteria.getCategoryId() != null) {
                predicates.add(cb.equal(root.get("categoryId"), criteria.getCategoryId().longValue()));
            }
            if (criteria.getMinPrice() != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("priceBase"), criteria.getMinPrice()));
            }
            if (criteria.getMaxPrice() != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("priceBase"), criteria.getMaxPrice()));
            }
            if (criteria.getAllowCustomization() != null) {
                predicates.add(cb.equal(root.get("allowCustomization"), criteria.getAllowCustomization()));
            }
            if (hasText(criteria.getSize()) || hasText(criteria.getColor()) || hasText(criteria.getGender())) {
                predicates.add(cb.exists(activeVariantMatching(criteria, root, query.subquery(Long.class), cb)));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    public static Sort sortOf(String sort) {
        if (sort == null) {
            return Sort.by(Sort.Direction.DESC, "createdAt");
        }
        return switch (sort) {
            case "price_asc" -> Sort.by(Sort.Direction.ASC, "priceBase");
            case "price_desc" -> Sort.by(Sort.Direction.DESC, "priceBase");
            case "name_asc" -> Sort.by(Sort.Direction.ASC, "productName");
            default -> Sort.by(Sort.Direction.DESC, "createdAt");
        };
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
