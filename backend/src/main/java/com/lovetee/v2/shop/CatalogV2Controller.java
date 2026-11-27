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
import com.lovetee.shop.StoreInfo;
import com.lovetee.shop.StoreSettingsService;
import com.lovetee.v2.common.SortParam;
import com.lovetee.v2.common.V2Page;
import com.lovetee.v2.common.V2Paging;
import com.lovetee.v2.common.V2Params;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/** API v2, public catalogue: shop information, active categories, products for sale and the Love Day milestones. */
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
    private final StoreSettingsService storeSettingsService;

    @Tag(name = ApiDocGroups.CATALOG)
    @Operation(summary = "Thông tin cửa hàng",
            description = "Tên, SĐT, email, địa chỉ, lời cảm ơn in trên hoá đơn. Công khai. v1: GET /store-info")
    @GetMapping("/store-info")
    public StoreInfo storeInfo() {
        return storeSettingsService.info();
    }

    /** Reference list (not paged). */
    @Tag(name = ApiDocGroups.CATALOG)
    @Operation(summary = "Danh mục đang hoạt động",
            description = "Mảng, không phân trang. v1: GET /categories")
    @GetMapping("/categories")
    public List<CategoryResponse> categories() {
        return categoryService.getActiveCategories();
    }

    /**
     * Products for sale. categoryId includes its sub-categories; clothingSize / color / gender match an active variant.
     * sort: createdAt,desc (default) | price,asc | price,desc | name,asc. size = page size (12 by default).
     */
    @Tag(name = ApiDocGroups.CATALOG)
    @Operation(summary = "Tìm sản phẩm",
            description = "size = cỡ trang (mặc định 12), clothingSize = size áo. sort: createdAt,desc (mặc định) | price,asc | price,desc | name,asc; giá trị khác → 400. v1: GET /products (pageSize, sort=newest|price_asc…)")
    @GetMapping("/products")
    public V2Page<ProductSummaryResponse> products(@RequestParam(required = false) String keyword,
                                                   @RequestParam(required = false) Integer categoryId,
                                                   @RequestParam(required = false) BigDecimal minPrice,
                                                   @RequestParam(required = false) BigDecimal maxPrice,
                                                   @RequestParam(required = false) String clothingSize,
                                                   @RequestParam(required = false) String color,
                                                   @RequestParam(required = false) String gender,
                                                   @RequestParam(required = false) Boolean allowCustomization,
                                                   @RequestParam(required = false) String collection,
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
        criteria.setCollection(V2Params.oneOf("collection", collection, List.of("single", "pair")));
        criteria.setSort(PRODUCT_SORTS.get(order.value()));
        return V2Page.of(productService.searchProducts(criteria, paging.page(), paging.size()));
    }

    /** 404 when the product is not for sale (discontinued or unknown). */
    @Tag(name = ApiDocGroups.CATALOG)
    @Operation(summary = "Chi tiết sản phẩm",
            description = "404 Problem Details khi ngừng bán. v1: GET /products/{id}")
    @GetMapping("/products/{productId}")
    public ProductDetailResponse product(@PathVariable Long productId) {
        return productService.getProduct(productId);
    }

    /** Active Love Day milestones with their reward text. */
    @Tag(name = ApiDocGroups.COUPLE)
    @Operation(summary = "Các cột mốc Love Day đang bật",
            description = "Công khai, mảng. v1: GET /milestones")
    @GetMapping("/milestones")
    public List<MilestoneResponse> milestones() {
        return milestoneService.listPublic();
    }
}
