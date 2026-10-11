package com.lovetee.v2.shop;

import com.lovetee.category.CategoryService;
import com.lovetee.category.dto.CategoryResponse;
import com.lovetee.common.response.ApiVersion;
import com.lovetee.couple.dto.response.MilestoneResponse;
import com.lovetee.couple.service.MilestoneService;
import com.lovetee.product.dto.ProductDetailResponse;
import com.lovetee.product.dto.ProductSearchCriteria;
import com.lovetee.product.dto.ProductSummaryResponse;
import com.lovetee.product.service.ProductService;
import com.lovetee.v2.common.SortParam;
import com.lovetee.v2.common.V2Page;
import com.lovetee.v2.common.V2Paging;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

/** API v2, public catalogue: active categories, products for sale and the Love Day milestones. */
@RestController
@RequestMapping(ApiVersion.V2)
@RequiredArgsConstructor
public class CatalogV2Controller {

    /** v2 sort values and the v1 names ProductService reads. */
    private static final Map<String, String> PRODUCT_SORTS = Map.of(
            "createdAt,desc", "newest",
            "price,asc", "price_asc",
            "price,desc", "price_desc",
            "name,asc", "name_asc");

    private final ProductService productService;
    private final CategoryService categoryService;
    private final MilestoneService milestoneService;

    /** Reference list (not paged). */
    @GetMapping("/categories")
    public List<CategoryResponse> categories() {
        return categoryService.getActiveCategories();
    }

    /**
     * Products for sale. categoryId includes its sub-categories; clothingSize / color / gender match an active variant.
     * sort: createdAt,desc (default) | price,asc | price,desc | name,asc. size = page size (12 by default).
     */
    @GetMapping("/products")
    public V2Page<ProductSummaryResponse> products(@RequestParam(required = false) String keyword,
                                                   @RequestParam(required = false) Integer categoryId,
                                                   @RequestParam(required = false) BigDecimal minPrice,
                                                   @RequestParam(required = false) BigDecimal maxPrice,
                                                   @RequestParam(required = false) String clothingSize,
                                                   @RequestParam(required = false) String color,
                                                   @RequestParam(required = false) String gender,
                                                   @RequestParam(required = false) Boolean allowCustomization,
                                                   @RequestParam(required = false) String sort,
                                                   @RequestParam(defaultValue = "0") int page,
                                                   @RequestParam(defaultValue = "12") int size) {
        V2Paging paging = V2Paging.of(page, size);
        SortParam order = SortParam.parse(sort, "createdAt,desc", List.copyOf(PRODUCT_SORTS.keySet()));
        ProductSearchCriteria criteria = new ProductSearchCriteria();
        criteria.setKeyword(keyword);
        criteria.setCategoryId(categoryId);
        criteria.setMinPrice(minPrice);
        criteria.setMaxPrice(maxPrice);
        criteria.setSize(clothingSize);
        criteria.setColor(color);
        criteria.setGender(gender);
        criteria.setAllowCustomization(allowCustomization);
        criteria.setSort(PRODUCT_SORTS.get(order.value()));
        return V2Page.of(productService.searchProducts(criteria, paging.page(), paging.size()));
    }

    /** 404 when the product is not for sale (discontinued or unknown). */
    @GetMapping("/products/{productId}")
    public ProductDetailResponse product(@PathVariable Long productId) {
        return productService.getProduct(productId);
    }

    /** Active Love Day milestones with their reward text. */
    @GetMapping("/milestones")
    public List<MilestoneResponse> milestones() {
        return milestoneService.listPublic();
    }
}
