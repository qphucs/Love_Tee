package com.lovetee.product.service;

import org.junit.jupiter.api.Test;

import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class SkuGeneratorTest {

    @Test
    void codeColorSizeWithoutAccentsInUpperCase() {
        assertThat(SkuGenerator.skuOf("SP000012", "Hồng pastel", "M", "unisex", sku -> false))
                .isEqualTo("SP000012-HONG-PASTEL-M");
        assertThat(SkuGenerator.skuOf("SP000012", "Đỏ đô", "xxl", "unisex", sku -> false))
                .isEqualTo("SP000012-DO-DO-XXL");
    }

    @Test
    void gendersOfACoupleProductGetTheirOwnSku() {
        assertThat(SkuGenerator.skuOf("SP000001", "Trắng", "M", "male", sku -> false)).isEqualTo("SP000001-TRANG-M-NAM");
        assertThat(SkuGenerator.skuOf("SP000001", "Trắng", "M", "female", sku -> false)).isEqualTo("SP000001-TRANG-M-NU");
    }

    @Test
    void aTakenSkuGetsASuffix() {
        Set<String> taken = Set.of("SP000001-HONG-M", "SP000001-HONG-M-2");
        assertThat(SkuGenerator.skuOf("SP000001", "hong", "M", "unisex", taken::contains)).isEqualTo("SP000001-HONG-M-3");
    }

    @Test
    void neverLongerThanTheColumn() {
        String sku = SkuGenerator.skuOf("SP000001", "Xanh ngọc bích pha chút ánh kim lấp lánh rất dài", "XXL", "female",
                s -> false);
        assertThat(sku).hasSizeLessThanOrEqualTo(50).startsWith("SP000001-XANH-NGOC").endsWith("-XXL-NU");
    }
}
