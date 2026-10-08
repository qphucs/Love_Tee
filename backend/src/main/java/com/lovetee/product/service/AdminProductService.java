package com.lovetee.product.service;

import com.lovetee.category.Category;
import com.lovetee.category.CategoryRepository;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.common.util.SlugUtils;
import com.lovetee.inventory.entity.StockMovementType;
import com.lovetee.inventory.service.InventoryService;
import com.lovetee.product.dto.ProductDetailResponse;
import com.lovetee.product.dto.ProductImageResponse;
import com.lovetee.product.dto.ProductSearchCriteria;
import com.lovetee.product.dto.ProductSummaryResponse;
import com.lovetee.product.dto.ProductVariantResponse;
import com.lovetee.product.dto.admin.*;
import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductImage;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.product.repository.ProductImageRepository;
import com.lovetee.product.repository.ProductRepository;
import com.lovetee.product.repository.ProductSpecifications;
import com.lovetee.product.repository.ProductVariantRepository;
import com.lovetee.store.Store;
import com.lovetee.store.StoreRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Admin management of products, variants, images and stock.
 * Nothing is hard-deleted: products, variants and images are hidden with is_active = false,
 * and "out of stock" is stock_quantity = 0.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class AdminProductService {

    private static final int MAX_PAGE_SIZE = 100;

    private final ProductRepository productRepository;
    private final ProductVariantRepository variantRepository;
    private final ProductImageRepository imageRepository;
    private final CategoryRepository categoryRepository;
    private final StoreRepository storeRepository;
    private final ProductMapper productMapper;
    private final InventoryService inventoryService;
    private final SecurityUtils securityUtils;

    // ---------------------------------------------------------------- products

    @Transactional(readOnly = true)
    public PageResponse<ProductSummaryResponse> searchProducts(ProductSearchCriteria criteria, int page, int pageSize) {
        PageRequest pageRequest = PageRequest.of(Math.max(page, 0), Math.min(Math.max(pageSize, 1), MAX_PAGE_SIZE),
                ProductSpecifications.sortOf(criteria.getSort()));
        Page<Product> products = productRepository.findAll(ProductSpecifications.matching(criteria, false), pageRequest);
        List<ProductVariant> variants = products.getContent().stream()
                .flatMap(product -> productMapper.variantsOf(product, true).stream())
                .toList();
        Map<Long, Integer> stock = productMapper.stockByVariantId(variants);
        return PageResponse.from(products, product -> productMapper.toSummary(product, false, stock));
    }

    @Transactional(readOnly = true)
    public ProductStatisticsResponse getStatistics() {
        long total = productRepository.countByDeletedAtIsNull();
        long active = productRepository.countByIsActiveTrueAndDeletedAtIsNull();
        return ProductStatisticsResponse.builder()
                .totalProducts(total)
                .activeProducts(active)
                .inactiveProducts(total - active)
                .outOfStockVariants(variantRepository.countActiveVariantsOutOfStock())
                .build();
    }

    @Transactional(readOnly = true)
    public ProductDetailResponse getProduct(Long productId) {
        return productMapper.toDetail(findProduct(productId), false);
    }

    public ProductDetailResponse createProduct(ProductUpsertRequest request) {
        Category category = findCategory(request.getCategoryId());
        String slug = resolveProductSlug(request.getSlug(), request.getProductName(), null);

        Product product = Product.builder()
                .categoryId(category.getCategoryId().longValue())
                .category(category)
                .productName(request.getProductName().trim())
                .slug(slug)
                .description(blankToNull(request.getDescription()))
                .priceBase(request.getPriceBase())
                .allowCustomization(Boolean.TRUE.equals(request.getAllowCustomization()))
                .isActive(request.getIsActive() == null || request.getIsActive())
                .build();
        product = productRepository.saveAndFlush(product);

        for (VariantUpsertRequest variantRequest : request.getVariants()) {
            createVariant(product, variantRequest);
        }
        List<String> imageUrls = request.getImageUrls();
        for (int index = 0; index < imageUrls.size(); index++) {
            ProductImage image = ProductImage.builder()
                    .imageUrl(imageUrls.get(index).trim())
                    .isThumbnail(index == 0)
                    .displayOrder(index)
                    .isActive(true)
                    .build();
            product.getImages().add(image);
            image.setProduct(product);
        }
        productRepository.saveAndFlush(product);
        return productMapper.toDetail(product, false);
    }

    public ProductDetailResponse updateProduct(Long productId, ProductUpsertRequest request) {
        Product product = findProduct(productId);
        Category category = findCategory(request.getCategoryId());

        product.setCategoryId(category.getCategoryId().longValue());
        product.setCategory(category);
        product.setProductName(request.getProductName().trim());
        product.setSlug(resolveProductSlug(request.getSlug(), request.getProductName(), productId));
        product.setDescription(blankToNull(request.getDescription()));
        product.setPriceBase(request.getPriceBase());
        if (request.getAllowCustomization() != null) {
            product.setAllowCustomization(request.getAllowCustomization());
        }
        if (request.getIsActive() != null) {
            product.setIsActive(request.getIsActive());
        }
        productRepository.save(product);
        return productMapper.toDetail(product, false);
    }

    /** Hide (false) or show (true) a product. Hiding is the "delete" of the admin UI. */
    public ProductDetailResponse updateProductStatus(Long productId, boolean isActive) {
        Product product = findProduct(productId);
        product.setIsActive(isActive);
        productRepository.save(product);
        return productMapper.toDetail(product, false);
    }

    // ---------------------------------------------------------------- variants

    public ProductVariantResponse addVariant(Long productId, VariantUpsertRequest request) {
        Product product = findProduct(productId);
        ProductVariant variant = createVariant(product, request);
        return toVariantResponse(variant);
    }

    public ProductVariantResponse updateVariant(Long variantId, VariantUpsertRequest request) {
        ProductVariant variant = findVariant(variantId);
        Product product = variant.getProduct();
        String sku = resolveSku(request.getSku(), product, request);
        if (variantRepository.existsBySkuAndVariantIdNot(sku, variantId)) {
            throw new BadRequestException("SKU " + sku + " đã tồn tại");
        }
        String barcode = blankToNull(request.getBarcode());
        if (barcode != null && variantRepository.existsByBarcodeAndVariantIdNot(barcode, variantId)) {
            throw new BadRequestException("Mã vạch " + barcode + " đã tồn tại");
        }
        ensureUniqueOption(product, request, variantId);

        variant.setSku(sku);
        variant.setBarcode(barcode);
        variant.setGender(request.getGender());
        variant.setSize(request.getSize().trim());
        variant.setColor(request.getColor().trim());
        variant.setPriceOverride(request.getPriceOverride());
        if (request.getWeightG() != null) {
            variant.setWeightG(request.getWeightG());
        }
        if (request.getIsActive() != null) {
            variant.setIsActive(request.getIsActive());
        }
        return toVariantResponse(variantRepository.save(variant));
    }

    /** Hide (false) or show (true) a variant; hidden variants cannot be added to carts. */
    public ProductVariantResponse updateVariantStatus(Long variantId, boolean isActive) {
        ProductVariant variant = findVariant(variantId);
        variant.setIsActive(isActive);
        return toVariantResponse(variantRepository.save(variant));
    }

    // ---------------------------------------------------------------- images

    public ProductImageResponse addImage(Long productId, ProductImageRequest request) {
        Product product = findProduct(productId);
        boolean hasActiveImage = product.getImages().stream().anyMatch(image -> Boolean.TRUE.equals(image.getIsActive()));
        boolean makeThumbnail = Boolean.TRUE.equals(request.getIsThumbnail()) || !hasActiveImage;
        if (makeThumbnail) {
            clearThumbnail(product);
        }
        int nextOrder = product.getImages().stream()
                .mapToInt(image -> image.getDisplayOrder() == null ? 0 : image.getDisplayOrder())
                .max().orElse(-1) + 1;

        ProductImage image = ProductImage.builder()
                .product(product)
                .imageUrl(request.getImageUrl().trim())
                .isThumbnail(makeThumbnail)
                .displayOrder(request.getDisplayOrder() != null ? request.getDisplayOrder() : nextOrder)
                .isActive(true)
                .build();
        product.getImages().add(image);
        return productMapper.toImage(imageRepository.save(image));
    }

    public ProductImageResponse updateImage(Long imageId, ProductImageUpdateRequest request) {
        ProductImage image = imageRepository.findById(imageId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy ảnh"));
        Product product = image.getProduct();

        if (request.getIsActive() != null) {
            image.setIsActive(request.getIsActive());
            if (!request.getIsActive()) {
                image.setIsThumbnail(false);
            }
        }
        if (Boolean.TRUE.equals(request.getIsThumbnail())) {
            if (!Boolean.TRUE.equals(image.getIsActive())) {
                throw new BadRequestException("Không thể đặt ảnh đã gỡ làm ảnh đại diện");
            }
            clearThumbnail(product);
            image.setIsThumbnail(true);
        }
        if (request.getDisplayOrder() != null) {
            image.setDisplayOrder(request.getDisplayOrder());
        }
        imageRepository.save(image);
        return productMapper.toImage(image);
    }

    // ---------------------------------------------------------------- stock

    /**
     * Sets (creates or updates) the stock of a variant in a store. Stock 0 marks it as out of stock. The difference is
     * written to the stock ledger (adjust) by the admin.
     */
    public ProductVariantResponse updateInventory(InventoryUpdateRequest request) {
        Store store = storeRepository.findById(request.getStoreId())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy cửa hàng/kho"));
        ProductVariant variant = findVariant(request.getVariantId());
        setStock(store.getStoreId(), variant, request.getStockQuantity(), blankToNull(request.getShelfLocation()));
        return toVariantResponse(variant);
    }

    // ---------------------------------------------------------------- helpers

    private ProductVariant createVariant(Product product, VariantUpsertRequest request) {
        String sku = resolveSku(request.getSku(), product, request);
        if (variantRepository.existsBySku(sku)) {
            throw new BadRequestException("SKU " + sku + " đã tồn tại");
        }
        String barcode = blankToNull(request.getBarcode());
        if (barcode != null && variantRepository.existsByBarcode(barcode)) {
            throw new BadRequestException("Mã vạch " + barcode + " đã tồn tại");
        }
        ensureUniqueOption(product, request, null);

        ProductVariant variant = ProductVariant.builder()
                .product(product)
                .sku(sku)
                .barcode(barcode)
                .gender(request.getGender())
                .size(request.getSize().trim())
                .color(request.getColor().trim())
                .priceOverride(request.getPriceOverride())
                .weightG(request.getWeightG() != null ? request.getWeightG() : 300)
                .isActive(request.getIsActive() == null || request.getIsActive())
                .build();
        variant = variantRepository.saveAndFlush(variant);
        product.getVariants().add(variant);

        if (request.getInitialStock() != null) {
            Store warehouse = storeRepository.findFirstByIsWarehouseTrueAndIsActiveTrueOrderByStoreIdAsc()
                    .orElseThrow(() -> new BadRequestException("Chưa có kho hàng đang hoạt động để nhập tồn"));
            inventoryService.setQuantity(warehouse.getStoreId(), variant.getVariantId().intValue(), request.getInitialStock(),
                    StockMovementType.IMPORT, "Tồn kho ban đầu khi tạo biến thể", securityUtils.getCurrentAccountId(), null, false);
        }
        return variant;
    }

    private void setStock(Integer storeId, ProductVariant variant, int quantity, String shelfLocation) {
        inventoryService.setQuantity(storeId, variant.getVariantId().intValue(), quantity, StockMovementType.ADJUST,
                "Quản trị cập nhật tồn kho", securityUtils.getCurrentAccountId(), shelfLocation, false);
    }

    /** A product cannot have two variants with the same gender + size + color. */
    private void ensureUniqueOption(Product product, VariantUpsertRequest request, Long currentVariantId) {
        boolean duplicate = product.getVariants().stream()
                .filter(existing -> !existing.getVariantId().equals(currentVariantId))
                .anyMatch(existing -> existing.getGender().equals(request.getGender())
                        && existing.getSize().equalsIgnoreCase(request.getSize().trim())
                        && existing.getColor().equalsIgnoreCase(request.getColor().trim()));
        if (duplicate) {
            throw new BadRequestException("Sản phẩm đã có biến thể " + request.getSize() + " / " + request.getColor()
                    + " / " + request.getGender());
        }
    }

    private String resolveSku(String requestedSku, Product product, VariantUpsertRequest request) {
        String sku = blankToNull(requestedSku);
        if (sku == null) {
            // e.g. product 12, size M, color "Hồng pastel", unisex -> P12-M-HONG-PASTEL-U
            sku = SlugUtils.toSlug("P" + product.getProductId() + "-" + request.getSize() + "-"
                    + request.getColor() + "-" + request.getGender().charAt(0));
        }
        sku = sku.trim().toUpperCase(Locale.ROOT);
        if (sku.length() > 50) {
            throw new BadRequestException("SKU tối đa 50 ký tự, vui lòng nhập SKU ngắn hơn");
        }
        return sku;
    }

    private String resolveProductSlug(String requestedSlug, String productName, Long currentProductId) {
        String requested = blankToNull(requestedSlug);
        String base = requested != null ? requested : SlugUtils.toSlug(productName);
        if (base.isEmpty()) {
            throw new BadRequestException("Không tạo được slug từ tên sản phẩm, vui lòng nhập slug");
        }
        if (requested != null) {
            boolean taken = currentProductId == null
                    ? productRepository.existsBySlug(base)
                    : productRepository.existsBySlugAndProductIdNot(base, currentProductId);
            if (taken) {
                throw new BadRequestException("Slug " + base + " đã được dùng cho sản phẩm khác");
            }
            return base;
        }
        // Generated slug: add -2, -3... until it is unique.
        String candidate = base;
        int suffix = 2;
        while (currentProductId == null
                ? productRepository.existsBySlug(candidate)
                : productRepository.existsBySlugAndProductIdNot(candidate, currentProductId)) {
            candidate = base + "-" + suffix++;
        }
        return candidate;
    }

    private void clearThumbnail(Product product) {
        product.getImages().forEach(image -> image.setIsThumbnail(false));
    }

    private ProductVariantResponse toVariantResponse(ProductVariant variant) {
        int stock = productMapper.stockByVariantId(List.of(variant)).getOrDefault(variant.getVariantId(), 0);
        return productMapper.toVariant(variant, stock, null);
    }

    private Product findProduct(Long productId) {
        return productRepository.findById(productId)
                .filter(product -> product.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy sản phẩm"));
    }

    private ProductVariant findVariant(Long variantId) {
        return variantRepository.findById(variantId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy biến thể"));
    }

    private Category findCategory(Integer categoryId) {
        return categoryRepository.findById(categoryId)
                .orElseThrow(() -> new BadRequestException("Danh mục không tồn tại"));
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
