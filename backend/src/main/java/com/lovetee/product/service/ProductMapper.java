package com.lovetee.product.service;

import com.lovetee.category.Category;
import com.lovetee.category.dto.CategoryResponse;
import com.lovetee.product.dto.ProductColorImagesResponse;
import com.lovetee.product.dto.ProductDetailResponse;
import com.lovetee.product.dto.ProductImageResponse;
import com.lovetee.product.dto.ProductPricingResponse;
import com.lovetee.product.dto.ProductSummaryResponse;
import com.lovetee.product.dto.ProductVariantResponse;
import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductColor;
import com.lovetee.product.entity.ProductImage;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.inventory.service.InventoryService;
import com.lovetee.inventory.service.InventoryService.StockLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.*;
import java.util.function.ToIntFunction;

/**
 * Builds product DTOs. Must be called inside a transaction because images, variants and category are lazy.
 * Shop view: only active variants and images; the stock shown is what can still be sold (stock minus the quantity held
 * for pending online orders). Admin view: everything, with stock on hand, reserved and available per variant.
 */
@Component
@RequiredArgsConstructor
public class ProductMapper {

    private final InventoryService inventoryService;
    private final ProductPricing pricing;

    /** Stock, reserved and available per variant id; variants without a stock row get 0. */
    public Map<Long, StockLevel> levelsByVariantId(Collection<ProductVariant> variants) {
        if (variants.isEmpty()) {
            return Map.of();
        }
        Map<Long, StockLevel> levels = new HashMap<>();
        inventoryService.levels(variants.stream().map(v -> v.getVariantId().intValue()).toList())
                .forEach((variantId, level) -> levels.put(variantId.longValue(), level));
        return levels;
    }

    /** What can still be sold online per variant id: stock minus the pending online orders. */
    public Map<Long, Integer> availableByVariantId(Collection<ProductVariant> variants) {
        return quantities(variants, StockLevel::available);
    }

    /** Stock on hand per variant id (admin totals). */
    public Map<Long, Integer> stockOnHandByVariantId(Collection<ProductVariant> variants) {
        return quantities(variants, StockLevel::stock);
    }

    private Map<Long, Integer> quantities(Collection<ProductVariant> variants, ToIntFunction<StockLevel> quantity) {
        Map<Long, Integer> result = new HashMap<>();
        levelsByVariantId(variants).forEach((variantId, level) -> result.put(variantId, quantity.applyAsInt(level)));
        return result;
    }

    public List<ProductVariant> variantsOf(Product product, boolean activeOnly) {
        return product.getVariants().stream()
                .filter(variant -> !activeOnly || Boolean.TRUE.equals(variant.getIsActive()))
                .sorted(Comparator.comparing(ProductVariant::getVariantId))
                .toList();
    }

    /**
     * Variants whose stock the admin sees: the active ones, or all of them for a discontinued product (its stock is
     * kept, only hidden from the shop).
     */
    public List<ProductVariant> stockedVariantsOf(Product product) {
        return variantsOf(product, Boolean.TRUE.equals(product.getIsActive()));
    }

    /** stock: available per variant for the shop view, stock on hand for the admin view. */
    public ProductSummaryResponse toSummary(Product product, boolean shopView, Map<Long, Integer> stock) {
        List<ProductVariant> variants = variantsOf(product, shopView);
        // Price range, colours and sizes always describe what is actually on sale.
        List<ProductVariant> sellable = variantsOf(product, true);
        Category category = product.getCategory();
        PriceRange prices = priceRange(product, sellable);
        List<ProductVariant> costed = shopView ? List.of()
                : sellable.stream().filter(variant -> variant.getCostPrice() != null).toList();
        PriceRange costs = range(costed.stream().map(ProductVariant::getCostPrice).toList());
        PriceRange margins = range(costed.stream()
                .map(variant -> pricing.single(variant).price().subtract(variant.getCostPrice())).toList());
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
                .pricing(pricingOf(product, sellable))
                .minCost(costs.min())
                .maxCost(costs.max())
                .minMargin(margins.min())
                .maxMargin(margins.max())
                .thumbnailUrl(thumbnailUrl(product))
                .allowCustomization(product.getAllowCustomization())
                .isActive(product.getIsActive())
                .colors(sellable.stream().map(ProductVariant::getColor).distinct().toList())
                .sizes(sellable.stream().map(ProductVariant::getSize).distinct().toList())
                .variantCount(variants.size())
                .totalStock((shopView ? sellable : stockedVariantsOf(product)).stream()
                        .mapToInt(v -> stock.getOrDefault(v.getVariantId(), 0)).sum())
                .createdAt(product.getCreatedAt())
                .updatedAt(product.getUpdatedAt())
                .build();
    }

    public ProductDetailResponse toDetail(Product product, boolean shopView) {
        List<ProductVariant> variants = variantsOf(product, shopView);
        Map<Long, StockLevel> levels = levelsByVariantId(variants);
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
                .pricing(pricingOf(product, sellable))
                .thumbnailUrl(thumbnailUrl(product))
                .allowCustomization(product.getAllowCustomization())
                .isActive(product.getIsActive())
                .totalStock((shopView ? sellable : stockedVariantsOf(product)).stream().mapToInt(v -> {
                    StockLevel level = levels.getOrDefault(v.getVariantId(), StockLevel.NONE);
                    return shopView ? level.available() : level.stock();
                }).sum())
                .images(sortedImages(product, shopView).stream().filter(image -> image.getColor() == null).map(this::toImage).toList())
                .colorImages(colorImages(product, shopView))
                .variants(variants.stream()
                        .map(v -> toVariant(v, levels.getOrDefault(v.getVariantId(), StockLevel.NONE), shopView))
                        .toList())
                .createdAt(product.getCreatedAt())
                .updatedAt(product.getUpdatedAt())
                .build();
    }

    /** Shop view: stockQuantity = available. Admin view: stockQuantity = on hand, plus reserved and available. */
    public ProductVariantResponse toVariant(ProductVariant variant, StockLevel level, boolean shopView) {
        return ProductVariantResponse.builder()
                .variantId(variant.getVariantId())
                .sku(variant.getSku())
                .gender(variant.getGender())
                .size(variant.getSize())
                .color(variant.getColor())
                .price(pricing.single(variant).price())
                .originalPrice(variant.getEffectivePrice())
                .priceOverride(variant.getPriceOverride())
                .costPrice(shopView ? null : variant.getCostPrice())
                .weightG(variant.getWeightG())
                .stockQuantity(shopView ? level.available() : level.stock())
                .reservedQuantity(shopView ? null : level.reserved())
                .availableQuantity(shopView ? null : level.available())
                .isActive(variant.getIsActive())
                .build();
    }

    public ProductImageResponse toImage(ProductImage image) {
        return ProductImageResponse.builder()
                .imageId(image.getImageId())
                .imageUrl(image.getImageUrl())
                .isThumbnail(image.getIsThumbnail())
                .displayOrder(image.getDisplayOrder())
                .isActive(image.getIsActive())
                .colorId(image.getColor() == null ? null : image.getColor().getColorId())
                .build();
    }

    /** Images grouped by colour, in the order of the colour list. */
    private List<ProductColorImagesResponse> colorImages(Product product, boolean activeOnly) {
        Map<ProductColor, List<ProductImageResponse>> groups = new LinkedHashMap<>();
        sortedImages(product, activeOnly).stream().filter(image -> image.getColor() != null)
                .forEach(image -> groups.computeIfAbsent(image.getColor(), color -> new ArrayList<>()).add(toImage(image)));
        return groups.entrySet().stream()
                .sorted(Comparator.comparing(entry -> entry.getKey().getDisplayOrder(), Comparator.nullsLast(Comparator.naturalOrder())))
                .map(entry -> ProductColorImagesResponse.builder()
                        .colorId(entry.getKey().getColorId())
                        .color(entry.getKey().getColorName())
                        .hexCode(entry.getKey().getHexCode())
                        .images(entry.getValue())
                        .build())
                .toList();
    }

    private List<ProductImage> sortedImages(Product product, boolean activeOnly) {
        return product.getImages().stream()
                .filter(image -> !activeOnly || Boolean.TRUE.equals(image.getIsActive()))
                .sorted(Comparator.comparing((ProductImage image) -> !Boolean.TRUE.equals(image.getIsActive()))
                        .thenComparing(image -> image.getColor() != null)
                        .thenComparing(image -> !Boolean.TRUE.equals(image.getIsThumbnail()))
                        .thenComparing(image -> Optional.ofNullable(image.getDisplayOrder()).orElse(0))
                        .thenComparing(ProductImage::getImageId, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();
    }

    /** Public access to the list thumbnail, used by other modules (e.g. custom requests). */
    public String thumbnailUrlOf(Product product) {
        return thumbnailUrl(product);
    }

    /** Thumbnail shown in lists: an active thumbnail image, otherwise the first active main image, otherwise one of a colour. */
    private String thumbnailUrl(Product product) {
        List<ProductImage> images = sortedImages(product, true);
        return images.isEmpty() ? null : images.get(0).getImageUrl();
    }

    /** Price range of a single shirt now (sale applied) over the variants on sale. */
    private PriceRange priceRange(Product product, List<ProductVariant> variants) {
        if (variants.isEmpty()) {
            BigDecimal shared = sharedSinglePrice(product).price();
            return new PriceRange(shared, shared);
        }
        List<BigDecimal> prices = variants.stream().map(variant -> pricing.single(variant).price()).toList();
        return new PriceRange(Collections.min(prices), Collections.max(prices));
    }

    /** Single and pair prices now, with the sale settings (see ProductPricing). */
    public ProductPricingResponse pricingOf(Product product, List<ProductVariant> sellable) {
        List<ProductVariant> priced = sellable.isEmpty() ? List.of(sharedVariant(product)) : sellable;
        List<ProductPricing.Price> singles = priced.stream().map(pricing::single).toList();
        ProductVariant cheapest = priced.stream()
                .min(Comparator.comparing(ProductVariant::getEffectivePrice)).orElseThrow();
        ProductPricing.Price cheapestSingle = pricing.single(sharedVariant(product));
        ProductPricing.PairPrice pair = pricing.pair(cheapest, cheapest);
        boolean allowPair = Boolean.TRUE.equals(product.getAllowPair());
        PromotionLookup.RunningPromotion promotion = pricing.promotionOf(product).orElse(null);
        return ProductPricingResponse.builder()
                .originalMinPrice(singles.stream().map(ProductPricing.Price::original).min(BigDecimal::compareTo).orElse(null))
                .originalMaxPrice(singles.stream().map(ProductPricing.Price::original).max(BigDecimal::compareTo).orElse(null))
                .minPrice(singles.stream().map(ProductPricing.Price::price).min(BigDecimal::compareTo).orElse(null))
                .maxPrice(singles.stream().map(ProductPricing.Price::price).max(BigDecimal::compareTo).orElse(null))
                .saleActive(promotion != null)
                .discountPercent(cheapestSingle.percentOff())
                .salePrice(promotion != null ? cheapestSingle.price() : null)
                .saleEndsAt(promotion != null ? promotion.endsAt() : null)
                .promotionId(promotion != null ? promotion.promotionId() : null)
                .promotionCode(promotion != null ? promotion.code() : null)
                .promotionName(promotion != null ? promotion.name() : null)
                .promotionPercent(promotion != null ? promotion.percent() : null)
                .allowPair(allowPair)
                .pairOriginalPrice(allowPair ? pair.original() : null)
                .pairPrice(allowPair ? pair.price() : null)
                .pairSaleActive(allowPair && pair.discounted())
                .pairDiscountPercent(allowPair ? pair.percentOff() : 0)
                .pairSalePrice(product.getPairPrice())
                .pairSaleStartsAt(product.getPairSaleStartsAt())
                .pairSaleEndsAt(product.getPairSaleEndsAt())
                .build();
    }

    /** A variant at the shared price, for the prices of a product without variants on sale. */
    private static ProductVariant sharedVariant(Product product) {
        return ProductVariant.builder().product(product).build();
    }

    private ProductPricing.Price sharedSinglePrice(Product product) {
        return pricing.single(sharedVariant(product));
    }

    /** Min and max of the values; both null when there are none. */
    private static PriceRange range(List<BigDecimal> values) {
        return values.isEmpty() ? new PriceRange(null, null) : new PriceRange(Collections.min(values), Collections.max(values));
    }

    private record PriceRange(BigDecimal min, BigDecimal max) {
    }
}
