package com.lovetee.product.dto.admin;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/** Body of POST /admin/products (create) and PUT /admin/products/{id} (update). */
@Data
public class ProductUpsertRequest {

    @NotNull(message = "Vui lòng chọn danh mục")
    private Integer categoryId;

    @NotBlank(message = "Vui lòng nhập tên sản phẩm")
    @Size(max = 200, message = "Tên sản phẩm tối đa 200 ký tự")
    private String productName;

    /** Optional: generated from the name when empty. */
    @Size(max = 200, message = "Slug tối đa 200 ký tự")
    @Pattern(regexp = "^$|^[a-z0-9]+(-[a-z0-9]+)*$", message = "Slug chỉ gồm chữ thường không dấu, số và dấu gạch ngang")
    private String slug;

    private String description;

    @NotNull(message = "Vui lòng nhập giá bán")
    @DecimalMin(value = "0", message = "Giá bán không được âm")
    @Digits(integer = 13, fraction = 2, message = "Giá bán không hợp lệ")
    private BigDecimal priceBase;

    /** Sale price of one shirt bought on its own (null = no discount); under priceBase. */
    @Digits(integer = 13, fraction = 2, message = "Giá giảm áo đơn không hợp lệ")
    private BigDecimal salePrice;

    /** Optional window of salePrice (null = no limit), Vietnam time. */
    private LocalDateTime saleStartsAt;
    private LocalDateTime saleEndsAt;

    /** Also sold as a pair ("Mở bán áo cặp"); null on update = unchanged. */
    private Boolean allowPair;

    /** Sale price of one pair of two shirts at the shared price (null = the pair costs 2 x the original price). */
    @Digits(integer = 13, fraction = 2, message = "Giá giảm áo cặp không hợp lệ")
    private BigDecimal pairPrice;

    private LocalDateTime pairSaleStartsAt;
    private LocalDateTime pairSaleEndsAt;

    private Boolean allowCustomization;

    /** true = the admin confirmed a sale price below the cost (giá vốn) of some variant (selling at a loss). */
    private Boolean confirmBelowCost;

    /** Create only (default true). The status of an existing product changes through PUT /status. */
    private Boolean isActive;

    /** Create only: variants to create together with the product (stock 0). Ignored on update. */
    @Valid
    private List<VariantUpsertRequest> variants = new ArrayList<>();

    /** Create only: uploaded images (/uploads/...) or http(s) URLs; the first one becomes the thumbnail. */
    private List<@NotBlank(message = "Đường dẫn ảnh không được để trống") @Pattern(regexp = "^(https?://|/uploads/).+",
            message = "Ảnh phải là ảnh tải lên hoặc đường dẫn http(s)") String> imageUrls = new ArrayList<>();

    /** Create only: images of the colours the new variants have. */
    @Valid
    private List<ColorImage> colorImages = new ArrayList<>();

    /** Create only: the first stock receipt; empty = the product starts with quantity 0. */
    @Valid
    private ProductImportRequest initialImport;

    @Data
    public static class ColorImage {
        @NotBlank(message = "Vui lòng chọn màu của ảnh")
        private String color;

        @NotBlank(message = "Đường dẫn ảnh không được để trống")
        @Pattern(regexp = "^(https?://|/uploads/).+", message = "Ảnh phải là ảnh tải lên hoặc đường dẫn http(s)")
        private String imageUrl;
    }
}
