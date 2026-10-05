package com.lovetee.product;

import com.lovetee.product.entity.ProductImage;
import lombok.Data;
import java.math.BigDecimal;
import java.util.List;
import com.lovetee.category.Category;
@Data
public class ProductDTO {
    private Long productId;
    private String productName;
    private String slug;
    private Integer categoryId;
    private String categoryName;
    private String description;
    private BigDecimal priceBase;
    private Boolean allowCustomization;
    private String thumbnailUrl;
    private BigDecimal minPrice;
    private BigDecimal maxPrice;
    private Integer totalStock;
    private Boolean isActive;
    private Category category;
    private List<ProductImage> images;
    private List<ProductVariantDTO> variants;
}
