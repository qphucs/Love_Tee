package com.lovetee.product.service;

import com.lovetee.category.Category;
import com.lovetee.category.dto.CategoryResponse;
import com.lovetee.product.dto.ProductDetailResponse;
import com.lovetee.product.dto.ProductImageResponse;
import com.lovetee.product.dto.ProductSummaryResponse;
import com.lovetee.product.dto.ProductVariantResponse;
import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductImage;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.store.StoreInventoryRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.*;

/** Builds product DTOs. Must be called inside a transaction because images, variants and category are lazy. */
@Component
@RequiredArgsConstructor
public class ProductMapper {

    private final StoreInventoryRepository storeInventoryRepository;

    /** Total stock per variant id across all stores; variants without inventory rows get 0. */
    public Map<Long, Integer> stockByVariantId(Collection<ProductVariant> variants) {
        if (variants.isEmpty()) {
            return Map.of();
        }
        List<Integer> variantIds = variants.stream().map(v -> v.getVariantId().intValue()).toList();
        Map<Long, Integer> stock = new HashMap<>();
        for (Object[] row : storeInventoryRepository.sumStockByVariantIds(variantIds)) {
            stock.put(((Number) row[0]).longValue(), ((Number) row[1]).intValue());
        }
        return stock;
    }

    public List<ProductVariant> variantsOf(Product product, boolean activeOnly) {
        return product.getVariants().stream()
                .filter(variant -> !activeOnly || Boolean.TRUE.equals(variant.getIsActive()))
                .sorted(Comparator.comparing(ProductVariant::getVariantId))
                .toList();
    }

    public ProductSummaryResponse toSummary(Product product, boolean activeVariantsOnly, Map<Long, Integer> stock) {
        List<ProductVariant> variants = variantsOf(product, activeVariantsOnly);
        Category category = product.getCategory();
        return ProductSummaryResponse.builder()
                .productId(product.getProductId())
                .productName(product.getProductName())
                .slug(product.getSlug())
                .categoryId(category != null ? category.getCategoryId() : null)
                .categoryName(category != null ? category.getCategoryName() : null)
                .priceBase(product.getPriceBase())
                .minPrice(priceRange(product, variants).min())
                .maxPrice(priceRange(product, variants).max())
                .thumbnailUrl(thumbnailUrl(product))
                .allowCustomization(product.getAllowCustomization())
                .isActive(product.getIsActive())
                .colors(variants.stream().map(ProductVariant::getColor).distinct().toList())
                .sizes(variants.stream().map(ProductVariant::getSize).distinct().toList())
                .variantCount(variants.size())
                .totalStock(variants.stream().mapToInt(v -> stock.getOrDefault(v.getVariantId(), 0)).sum())
                .createdAt(product.getCreatedAt())
                .updatedAt(product.getUpdatedAt())
                .build();
    }

    public ProductDetailResponse toDetail(Product product, boolean activeVariantsOnly) {
        List<ProductVariant> variants = variantsOf(product, activeVariantsOnly);
        Map<Long, Integer> stock = stockByVariantId(variants);
        Category category = product.getCategory();
        PriceRange prices = priceRange(product, variants);

        return ProductDetailResponse.builder()
                .productId(product.getProductId())
                .productName(product.getProductName())
                .slug(product.getSlug())
                .description(product.getDescription())
                .category(category != null ? CategoryResponse.from(category) : null)
                .priceBase(product.getPriceBase())
                .minPrice(prices.min())
                .maxPrice(prices.max())
                .thumbnailUrl(thumbnailUrl(product))
                .allowCustomization(product.getAllowCustomization())
                .isActive(product.getIsActive())
                .totalStock(variants.stream().mapToInt(v -> stock.getOrDefault(v.getVariantId(), 0)).sum())
                .images(sortedImages(product).stream().map(this::toImage).toList())
                .variants(variants.stream().map(v -> toVariant(v, stock.getOrDefault(v.getVariantId(), 0))).toList())
                .createdAt(product.getCreatedAt())
                .updatedAt(product.getUpdatedAt())
                .build();
    }

    public ProductVariantResponse toVariant(ProductVariant variant, int stockQuantity) {
        return ProductVariantResponse.builder()
                .variantId(variant.getVariantId())
                .sku(variant.getSku())
                .barcode(variant.getBarcode())
                .gender(variant.getGender())
                .size(variant.getSize())
                .color(variant.getColor())
                .price(variant.getEffectivePrice())
                .priceOverride(variant.getPriceOverride())
                .weightG(variant.getWeightG())
                .stockQuantity(stockQuantity)
                .isActive(variant.getIsActive())
                .build();
    }

    private ProductImageResponse toImage(ProductImage image) {
        return ProductImageResponse.builder()
                .imageId(image.getImageId())
                .imageUrl(image.getImageUrl())
                .isThumbnail(image.getIsThumbnail())
                .displayOrder(image.getDisplayOrder())
                .build();
    }

    private List<ProductImage> sortedImages(Product product) {
        return product.getImages().stream()
                .sorted(Comparator.comparing((ProductImage image) -> !Boolean.TRUE.equals(image.getIsThumbnail()))
                        .thenComparing(image -> Optional.ofNullable(image.getDisplayOrder()).orElse(0)))
                .toList();
    }

    private String thumbnailUrl(Product product) {
        List<ProductImage> images = sortedImages(product);
        return images.isEmpty() ? null : images.get(0).getImageUrl();
    }

    private PriceRange priceRange(Product product, List<ProductVariant> variants) {
        if (variants.isEmpty()) {
            return new PriceRange(product.getPriceBase(), product.getPriceBase());
        }
        List<BigDecimal> prices = variants.stream().map(ProductVariant::getEffectivePrice).toList();
        return new PriceRange(Collections.min(prices), Collections.max(prices));
    }

    private record PriceRange(BigDecimal min, BigDecimal max) {
    }
}
