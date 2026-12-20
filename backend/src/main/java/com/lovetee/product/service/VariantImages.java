package com.lovetee.product.service;

import com.lovetee.product.entity.ProductImage;
import com.lovetee.product.entity.ProductVariant;

import java.util.Comparator;
import java.util.Optional;

/** Picture of one variant in a cart, an order or the till: the photo of its own colour, not the product's main one. */
public final class VariantImages {

    private VariantImages() {
    }

    /** An image of the variant's colour first, then the product's main image; thumbnail first, removed images never. */
    public static String imageOf(ProductVariant variant) {
        if (variant == null || variant.getProduct() == null || variant.getProduct().getImages() == null) {
            return null;
        }
        String color = variant.getColor() == null ? "" : variant.getColor().trim();
        Comparator<ProductImage> order = Comparator
                .comparing((ProductImage img) -> !sameColor(img, color))
                .thenComparing(img -> img.getColor() != null)
                .thenComparing(img -> !Boolean.TRUE.equals(img.getIsThumbnail()))
                .thenComparing(img -> Optional.ofNullable(img.getDisplayOrder()).orElse(0))
                .thenComparing(ProductImage::getImageId, Comparator.nullsLast(Comparator.naturalOrder()));
        return variant.getProduct().getImages().stream()
                .filter(img -> !Boolean.FALSE.equals(img.getIsActive()))
                .min(order)
                .map(ProductImage::getImageUrl)
                .orElse(null);
    }

    private static boolean sameColor(ProductImage image, String color) {
        return image.getColor() != null && image.getColor().getColorName() != null
                && image.getColor().getColorName().trim().equalsIgnoreCase(color);
    }
}
