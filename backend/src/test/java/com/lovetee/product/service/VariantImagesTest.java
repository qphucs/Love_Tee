package com.lovetee.product.service;

import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductColor;
import com.lovetee.product.entity.ProductImage;
import com.lovetee.product.entity.ProductVariant;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class VariantImagesTest {

    private final ProductColor black = ProductColor.builder().colorId(1).colorName("Đen").build();
    private final ProductColor pink = ProductColor.builder().colorId(2).colorName("Hồng phấn").build();

    private static ProductImage image(long id, String url, ProductColor color, boolean thumbnail, boolean active) {
        return ProductImage.builder().imageId(id).imageUrl(url).color(color).isThumbnail(thumbnail)
                .displayOrder(0).isActive(active).build();
    }

    private static ProductVariant variant(String color, ProductImage... images) {
        Product product = Product.builder().images(new ArrayList<>(List.of(images))).build();
        return ProductVariant.builder().product(product).color(color).build();
    }

    @Test
    void blackShirtShowsTheBlackPhotoNotTheMainOne() {
        ProductVariant v = variant("Đen", image(1, "main.jpg", null, true, true),
                image(2, "pink.jpg", pink, false, true), image(3, "black.jpg", black, false, true));
        assertThat(VariantImages.imageOf(v)).isEqualTo("black.jpg");
    }

    @Test
    void colourMatchIgnoresCaseAndSpaces() {
        ProductVariant v = variant(" hồng PHẤN ", image(1, "main.jpg", null, true, true), image(2, "pink.jpg", pink, false, true));
        assertThat(VariantImages.imageOf(v)).isEqualTo("pink.jpg");
    }

    @Test
    void noPhotoOfTheColourFallsBackToTheMainThumbnail() {
        ProductVariant v = variant("Trắng", image(1, "pink.jpg", pink, false, true),
                image(2, "main2.jpg", null, false, true), image(3, "main.jpg", null, true, true));
        assertThat(VariantImages.imageOf(v)).isEqualTo("main.jpg");
    }

    @Test
    void removedPhotoIsNeverShown() {
        ProductVariant v = variant("Đen", image(1, "main.jpg", null, true, true), image(2, "black-old.jpg", black, false, false));
        assertThat(VariantImages.imageOf(v)).isEqualTo("main.jpg");
    }

    @Test
    void noImageGivesNull() {
        assertThat(VariantImages.imageOf(variant("Đen"))).isNull();
    }
}
