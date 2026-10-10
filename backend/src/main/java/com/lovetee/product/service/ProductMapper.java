package com.lovetee.product.service;

import com.lovetee.category.Category;
import com.lovetee.category.dto.CategoryResponse;
import com.lovetee.product.dto.InventoryResponse;
import com.lovetee.product.dto.ProductDetailResponse;
import com.lovetee.product.dto.ProductImageResponse;
import com.lovetee.product.dto.ProductSummaryResponse;
import com.lovetee.product.dto.ProductVariantResponse;
import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductImage;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.store.Store;
import com.lovetee.store.StoreInventory;
import com.lovetee.store.StoreInventoryRepository;
import com.lovetee.store.StoreRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Builds product DTOs. Must be called inside a transaction because images, variants and category are lazy.
 * Shop view: only active variants and images. Admin view: everything, plus stock per store.
 */
@Component
@RequiredArgsConstructor
public class ProductMapper {

    private final StoreInventoryRepository storeInventoryRepository;
    private final StoreRepository storeRepository;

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

    public ProductSummaryResponse toSummary(Product product, boolean shopView, Map<Long, Integer> stock) {
        List<ProductVariant> variants = variantsOf(product, shopView);
        // Price range, colours and sizes always describe what is actually on sale.
        List<ProductVariant> sellable = variantsOf(product, true);
        Category category = product.getCategory();
        PriceRange prices = priceRange(product, sellable);
        return ProductSummaryResponse.builder()
                .productId(product.getProductId())
                .productCode(product.getProductCode())
                .productName(product.getProductName())
                .slug(product.getSlug())
                .categoryId(category != null ? category.getCategoryId() : null)
                .categoryName(category != null ? category.getCategoryName() : null)
                .priceBase(product.getPriceBase())
                .minPrice(prices.min())
                .maxPrice(prices.max())
                .thumbnailUrl(thumbnailUrl(product))
                .allowCustomization(product.getAllowCustomization())
                .isActive(product.getIsActive())
                .colors(sellable.stream().map(ProductVariant::getColor).distinct().toList())
                .sizes(sellable.stream().map(ProductVariant::getSize).distinct().toList())
                .variantCount(variants.size())
                .totalStock(sellable.stream().mapToInt(v -> stock.getOrDefault(v.getVariantId(), 0)).sum())
                .createdAt(product.getCreatedAt())
                .updatedAt(product.getUpdatedAt())
                .build();
    }

    public ProductDetailResponse toDetail(Product product, boolean shopView) {
        List<ProductVariant> variants = variantsOf(product, shopView);
        Map<Long, Integer> stock = stockByVariantId(variants);
        Map<Long, List<InventoryResponse>> inventories = shopView ? Map.of() : inventoriesByVariantId(variants);
        Category category = product.getCategory();
        List<ProductVariant> sellable = variantsOf(product, true);
        PriceRange prices = priceRange(product, sellable);

        return ProductDetailResponse.builder()
                .productId(product.getProductId())
                .productCode(product.getProductCode())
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
                .totalStock(sellable.stream().mapToInt(v -> stock.getOrDefault(v.getVariantId(), 0)).sum())
                .images(sortedImages(product, shopView).stream().map(this::toImage).toList())
                .variants(variants.stream()
                        .map(v -> toVariant(v, stock.getOrDefault(v.getVariantId(), 0), inventories.get(v.getVariantId())))
                        .toList())
                .createdAt(product.getCreatedAt())
                .updatedAt(product.getUpdatedAt())
                .build();
    }

    public ProductVariantResponse toVariant(ProductVariant variant, int stockQuantity, List<InventoryResponse> inventories) {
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
                .inventories(inventories)
                .build();
    }

    public ProductImageResponse toImage(ProductImage image) {
        return ProductImageResponse.builder()
                .imageId(image.getImageId())
                .imageUrl(image.getImageUrl())
                .isThumbnail(image.getIsThumbnail())
                .displayOrder(image.getDisplayOrder())
                .isActive(image.getIsActive())
                .build();
    }

    private Map<Long, List<InventoryResponse>> inventoriesByVariantId(List<ProductVariant> variants) {
        if (variants.isEmpty()) {
            return Map.of();
        }
        List<StoreInventory> rows = storeInventoryRepository.findByVariantIdIn(
                variants.stream().map(v -> v.getVariantId().intValue()).toList());
        Map<Integer, String> storeNames = storeRepository.findAllById(
                        rows.stream().map(StoreInventory::getStoreId).collect(Collectors.toSet())).stream()
                .collect(Collectors.toMap(Store::getStoreId, Store::getStoreName, (first, second) -> first));
        return rows.stream().collect(Collectors.groupingBy(
                row -> row.getVariantId().longValue(),
                Collectors.mapping(row -> InventoryResponse.builder()
                        .inventoryId(row.getInventoryId())
                        .storeId(row.getStoreId())
                        .storeName(storeNames.get(row.getStoreId()))
                        .stockQuantity(row.getStockQuantity())
                        .shelfLocation(row.getShelfLocation())
                        .build(), Collectors.toList())));
    }

    private List<ProductImage> sortedImages(Product product, boolean activeOnly) {
        return product.getImages().stream()
                .filter(image -> !activeOnly || Boolean.TRUE.equals(image.getIsActive()))
                .sorted(Comparator.comparing((ProductImage image) -> !Boolean.TRUE.equals(image.getIsActive()))
                        .thenComparing(image -> !Boolean.TRUE.equals(image.getIsThumbnail()))
                        .thenComparing(image -> Optional.ofNullable(image.getDisplayOrder()).orElse(0))
                        .thenComparing(ProductImage::getImageId, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();
    }

    /** Public access to the list thumbnail, used by other modules (e.g. custom requests). */
    public String thumbnailUrlOf(Product product) {
        return thumbnailUrl(product);
    }

    /** Thumbnail shown in lists: an active thumbnail image, otherwise the first active image. */
    private String thumbnailUrl(Product product) {
        List<ProductImage> images = sortedImages(product, true);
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
