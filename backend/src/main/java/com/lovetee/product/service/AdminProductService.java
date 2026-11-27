package com.lovetee.product.service;

import com.lovetee.category.Category;
import com.lovetee.category.CategoryRepository;
import com.lovetee.common.search.DateRanges;
import com.lovetee.category.CategoryTree;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.Paging;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.common.util.SlugUtils;
import com.lovetee.inventory.dto.StockDtos.DocumentLineRequest;
import com.lovetee.inventory.dto.StockDtos.DocumentRequest;
import com.lovetee.inventory.service.InventoryService;
import com.lovetee.inventory.service.InventoryService.WriteOff;
import com.lovetee.inventory.service.StockDocumentService;
import com.lovetee.product.dto.ProductDetailResponse;
import com.lovetee.product.dto.ProductImageResponse;
import com.lovetee.product.dto.ProductSummaryResponse;
import com.lovetee.product.dto.ProductVariantResponse;
import com.lovetee.product.dto.admin.*;
import com.lovetee.product.dto.admin.AdminProductDtos.DiscontinueCheck;
import com.lovetee.product.dto.admin.AdminProductDtos.NameCheck;
import com.lovetee.product.dto.admin.AdminProductDtos.ProductSaleRow;
import com.lovetee.product.dto.admin.AdminProductDtos.StatusChangeResult;
import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductColor;
import com.lovetee.product.entity.ProductImage;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.product.repository.AdminProductQuery;
import com.lovetee.product.repository.ProductColorRepository;
import com.lovetee.product.repository.ProductImageRepository;
import com.lovetee.product.repository.ProductRepository;
import com.lovetee.product.repository.ProductVariantRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.lovetee.common.util.MoneyFormat;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Admin management of products, variants and images. Nothing is deleted:
 * - "Xoá" / "Ngừng kinh doanh" a product: refused while pending online orders contain it; otherwise, in one
 *   transaction, the product and all its variants are turned off and their whole stock goes to 0 ('discontinue'
 *   movements). "Kinh doanh lại" turns them on again with stock 0: stock comes back only
 *   through a stock receipt. A variant is discontinued the same way, for its SKU only.
 * - Stock is never edited here: it changes only through stock documents, sales and cancellations (InventoryService).
 * - Codes are generated: product_code by the database (SP000001), SKU {product code}-{màu}-{size} by SkuGenerator;
 *   neither can be changed. Prices of old invoices are snapshots and do not follow a new price.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class AdminProductService {

    private final ProductRepository productRepository;
    private final ProductVariantRepository variantRepository;
    private final ProductImageRepository imageRepository;
    private final CategoryRepository categoryRepository;
    private final CategoryTree categoryTree;
    private final AdminProductQuery productQuery;
    private final ProductMapper productMapper;
    private final InventoryService inventoryService;
    private final SecurityUtils securityUtils;
    private final EntityManager entityManager;
    private final ProductColorRepository colorRepository;
    private final StockDocumentService stockDocumentService;
    private final ProductPricing pricing;

    // ---------------------------------------------------------------- products

    /**
     * stock: in | low | out; status: active | inactive; sort: createdAt | price | stock | name | code, asc / desc;
     * fromDate / toDate: created in that date range.
     */
    @Transactional(readOnly = true)
    public PageResponse<ProductSummaryResponse> searchProducts(String keyword, Integer categoryId, String status,
                                                               String stock, Boolean allowCustomization, String sort,
                                                               LocalDate fromDate, LocalDate toDate, int page, int size) {
        DateRanges.requireOrdered(fromDate, toDate);
        AdminProductQuery.Criteria criteria = new AdminProductQuery.Criteria(keyword,
                categoryTree.withDescendants(categoryId), status, stock, allowCustomization, sort, fromDate, toDate);
        int pageSize = Paging.size(size);
        int pageIndex = Paging.page(page);
        List<Long> ids = productQuery.searchIds(criteria, pageIndex * pageSize, pageSize);
        Map<Long, Product> products = productRepository.findAllById(ids).stream()
                .collect(Collectors.toMap(Product::getProductId, Function.identity()));
        List<Product> ordered = ids.stream().map(products::get).filter(Objects::nonNull).toList();
        List<ProductVariant> variants = ordered.stream()
                .flatMap(product -> productMapper.variantsOf(product, true).stream()).toList();
        Map<Long, Integer> stockByVariant = productMapper.stockOnHandByVariantId(variants);
        return PageResponse.of(ordered.stream().map(product -> productMapper.toSummary(product, false, stockByVariant)).toList(),
                pageIndex, pageSize, productQuery.count(criteria));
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

    /**
     * A new product with its variants, images and, when sent, its first stock receipt, in one transaction: any failure
     * leaves nothing. Without a receipt every variant starts at 0 and is filled by a stock receipt later.
     */
    public ProductDetailResponse createProduct(ProductUpsertRequest request) {
        String name = ProductNames.clean(request.getProductName());
        refuseDuplicateName(name, null);
        Category category = findCategory(request.getCategoryId());
        boolean active = request.getIsActive() == null || request.getIsActive();
        if (active && !Boolean.TRUE.equals(category.getIsActive())) {
            throw new ConflictException("Danh mục \"" + category.getCategoryName() + "\" đang ngừng hoạt động");
        }
        Product product = Product.builder()
                .categoryId(category.getCategoryId().longValue())
                .category(category)
                .productName(name)
                .slug(resolveProductSlug(request.getSlug(), name, null))
                .description(blankToNull(request.getDescription()))
                .priceBase(request.getPriceBase())
                .allowCustomization(Boolean.TRUE.equals(request.getAllowCustomization()))
                .isActive(active)
                .build();
        applyPrices(product, request);
        if (request.getInitialImport() != null) {
            refuseImportAboveSellingPrice(product, request);
        }
        // the generated product_code is read back after the insert (it prefixes the SKUs)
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
        int colorImageOrder = 0;
        for (ProductUpsertRequest.ColorImage colorImage : request.getColorImages()) {
            ProductImage image = ProductImage.builder()
                    .product(product)
                    .imageUrl(colorImage.getImageUrl().trim())
                    .color(colorOfVariants(product, colorImage.getColor()))
                    .isThumbnail(false)
                    .displayOrder(colorImageOrder++)
                    .isActive(true)
                    .build();
            product.getImages().add(image);
        }
        productRepository.saveAndFlush(product);
        String documentCode = request.getInitialImport() == null ? null : receiveFirstStock(product, request.getInitialImport());
        ProductDetailResponse detail = productMapper.toDetail(product, false);
        detail.setImportDocumentCode(documentCode);
        return detail;
    }

    /** Lines name a variant by size and colour (it has no id before this request): the usual receipt from here on. */
    private String receiveFirstStock(Product product, ProductImportRequest request) {
        DocumentRequest document = new DocumentRequest();
        document.setType("import");
        document.setDeclaredQuantity(request.getDeclaredQuantity());
        document.setSupplierName(request.getSupplierName());
        document.setNote(request.getNote());
        document.setLines(request.getLines().stream().map(line -> {
            ProductVariant variant = product.getVariants().stream()
                    .filter(candidate -> candidate.getSize().equalsIgnoreCase(line.getSize().trim())
                            && candidate.getColor().equalsIgnoreCase(line.getColor().trim()))
                    .findFirst()
                    .orElseThrow(() -> new BadRequestException("Phiếu nhập có dòng " + line.getSize().trim() + " / "
                            + line.getColor().trim() + " nhưng sản phẩm không có biến thể này"));
            DocumentLineRequest received = new DocumentLineRequest();
            received.setVariantId(variant.getVariantId().intValue());
            received.setQuantity(line.getQuantity());
            received.setUnitCost(line.getUnitCost());
            return received;
        }).toList());
        return stockDocumentService.create(securityUtils.getCurrentUser(), document).document().documentCode();
    }

    /** Information and price only: the status changes through PUT /status (discontinue / reactivate). */
    public ProductDetailResponse updateProduct(Long productId, ProductUpsertRequest request) {
        Product product = findProduct(productId);
        String name = ProductNames.clean(request.getProductName());
        refuseDuplicateName(name, productId);
        Category category = findCategory(request.getCategoryId());
        if (Boolean.TRUE.equals(product.getIsActive()) && !Boolean.TRUE.equals(category.getIsActive())) {
            throw new ConflictException("Danh mục \"" + category.getCategoryName() + "\" đang ngừng hoạt động");
        }
        product.setCategoryId(category.getCategoryId().longValue());
        product.setCategory(category);
        product.setProductName(name);
        product.setSlug(resolveProductSlug(request.getSlug(), name, productId));
        product.setDescription(blankToNull(request.getDescription()));
        product.setPriceBase(request.getPriceBase());
        if (request.getAllowCustomization() != null) {
            product.setAllowCustomization(request.getAllowCustomization());
        }
        applyPrices(product, request);
        refuseBelowCost(product.getVariants(), request.getConfirmBelowCost(), pricing);
        productRepository.save(product);
        return productMapper.toDetail(product, false);
    }

    /** The product form asks while the admin types; excludedId = the product being edited. */
    @Transactional(readOnly = true)
    public NameCheck checkName(String name, Long excludedId) {
        return productRepository.findOtherWithName(ProductNames.clean(name), excludedId)
                .map(other -> new NameCheck(false, other.getProductCode(), other.getProductName(), duplicateNameMessage(other)))
                .orElse(new NameCheck(true, null, null, null));
    }

    /** What "Ngừng kinh doanh" of the product would do (dialog), or why it is blocked. */
    @Transactional(readOnly = true)
    public DiscontinueCheck checkProductDiscontinue(Long productId) {
        Product product = findProduct(productId);
        return discontinueCheck(product.getProductCode(), product.getProductName(), product.getVariants());
    }

    /** false = "Ngừng kinh doanh" (stock of every SKU to 0), true = "Kinh doanh lại" (stock stays 0). */
    public StatusChangeResult setProductStatus(Long productId, boolean active) {
        Product product = lockProduct(productId);
        Integer actor = securityUtils.getCurrentAccountId();
        if (active) {
            Category category = product.getCategory();
            if (category != null && !Boolean.TRUE.equals(category.getIsActive())) {
                throw new ConflictException("Danh mục \"" + category.getCategoryName() + "\" đang ngừng hoạt động, hãy bật "
                        + "danh mục trước");
            }
            int changed = 0;
            for (ProductVariant variant : product.getVariants()) {
                if (!Boolean.TRUE.equals(variant.getIsActive())) {
                    variant.setIsActive(true);
                    changed++;
                }
            }
            product.setIsActive(true);
            productRepository.save(product);
            log.info("Account {} reactivated product {} ({} variant(s))", actor, product.getProductCode(), changed);
            return new StatusChangeResult(product.getProductCode(), true, 0, 0, changed);
        }
        DiscontinueCheck check = discontinueCheck(product.getProductCode(), product.getProductName(), product.getVariants());
        if (check.blocked()) {
            throw new ConflictException(blockedMessage(product.getProductCode(), check.pendingInvoiceCodes()));
        }
        int changed = 0;
        for (ProductVariant variant : product.getVariants()) {
            if (Boolean.TRUE.equals(variant.getIsActive())) {
                variant.setIsActive(false);
                changed++;
            }
        }
        product.setIsActive(false);
        productRepository.save(product);
        WriteOff writeOff = inventoryService.writeOffVariants(variantIds(product.getVariants()),
                "Ngừng kinh doanh sản phẩm " + product.getProductCode(), actor);
        log.info("Account {} discontinued product {}: {} SKU(s), {} unit(s) written off", actor, product.getProductCode(),
                writeOff.skuCount(), writeOff.units());
        return new StatusChangeResult(product.getProductCode(), false, writeOff.skuCount(), writeOff.units(), changed);
    }

    /** Recent sales of the product (invoice snapshots), newest first. */
    @Transactional(readOnly = true)
    public PageResponse<ProductSaleRow> sales(Long productId, String keyword, LocalDate fromDate, LocalDate toDate,
                                                 int page, int size) {
        findProduct(productId);
        DateRanges.requireOrdered(fromDate, toDate);
        int pageSize = Paging.size(size);
        int pageIndex = Paging.page(page);
        return PageResponse.of(productQuery.sales(productId, keyword, fromDate, toDate, pageIndex * pageSize, pageSize),
                pageIndex, pageSize, productQuery.countSales(productId, keyword, fromDate, toDate));
    }

    // ---------------------------------------------------------------- variants

    public ProductVariantResponse addVariant(Long productId, VariantUpsertRequest request) {
        Product product = lockProduct(productId);
        refuseWhenDiscontinued(product);
        return toVariantResponse(createVariant(product, request));
    }

    /** One colour in several sizes: all of them or none (one size the product already has refuses the whole request). */
    public List<ProductVariantResponse> addVariants(Long productId, VariantBatchRequest request) {
        Product product = lockProduct(productId);
        refuseWhenDiscontinued(product);
        List<ProductVariant> created = new ArrayList<>();
        for (String size : request.getSizes()) {
            VariantUpsertRequest variant = new VariantUpsertRequest();
            variant.setGender("unisex");
            variant.setSize(size);
            variant.setColor(request.getColor());
            variant.setPriceOverride(request.getPriceOverride());
            created.add(createVariant(product, variant));
        }
        return created.stream().map(this::toVariantResponse).toList();
    }

    /** Price and weight only: the SKU and its gender / size / color never change. */
    public ProductVariantResponse updateVariant(Long variantId, VariantUpsertRequest request) {
        ProductVariant variant = findVariant(variantId);
        boolean sameOption = variant.getGender().equals(request.getGender())
                && variant.getSize().equalsIgnoreCase(request.getSize().trim())
                && variant.getColor().equalsIgnoreCase(request.getColor().trim());
        if (!sameOption) {
            throw new BadRequestException("Không đổi được giới tính, size hoặc màu của " + variant.getSku()
                    + " (chúng tạo nên mã SKU). Hãy ngừng biến thể này và thêm biến thể mới");
        }
        variant.setPriceOverride(request.getPriceOverride());
        if (request.getWeightG() != null) {
            variant.setWeightG(request.getWeightG());
        }
        refuseBelowCost(List.of(variant), request.getConfirmBelowCost(), pricing);
        return toVariantResponse(variantRepository.save(variant));
    }

    /** Message prefix of the refusal below; the admin screen recognises it and asks to confirm selling at a loss. */
    public static final String BELOW_COST = "Giá bán thấp hơn giá vốn";

    /**
     * A sale price under the cost (giá vốn, weighted average of the purchase prices) sells at a loss: refused (409)
     * unless the admin confirms it (clearance, damaged goods). Variants never bought with a price have no cost.
     */
    static void refuseBelowCost(List<ProductVariant> variants, Boolean confirmed) {
        refuseBelowCost(variants, confirmed, null);
    }

    /**
     * Same check on the prices the shop sells at now: the single price (sale applied) and, when the pair sale is on, the
     * share of one shirt in a pair of two of this variant. pricing null = original prices only (older callers).
     */
    static void refuseBelowCost(List<ProductVariant> variants, Boolean confirmed, ProductPricing pricing) {
        if (Boolean.TRUE.equals(confirmed)) {
            return;
        }
        List<String> losses = new ArrayList<>();
        for (ProductVariant variant : variants) {
            if (!Boolean.TRUE.equals(variant.getIsActive()) || variant.getCostPrice() == null) {
                continue;
            }
            BigDecimal single = pricing == null ? variant.getEffectivePrice() : pricing.single(variant).price();
            if (single.compareTo(variant.getCostPrice()) < 0) {
                losses.add(variant.getSku() + ": bán " + MoneyFormat.vnd(single) + " < vốn "
                        + MoneyFormat.vnd(variant.getCostPrice()));
            } else if (pricing != null && pricing.pairSaleActive(variant.getProduct())) {
                BigDecimal share = pricing.pair(variant, variant).firstShare();
                if (share.compareTo(variant.getCostPrice()) < 0) {
                    losses.add(variant.getSku() + ": bán theo cặp " + MoneyFormat.vnd(share) + "/áo < vốn "
                            + MoneyFormat.vnd(variant.getCostPrice()));
                }
            }
        }
        if (!losses.isEmpty()) {
            throw new ConflictException(BELOW_COST + " (" + String.join("; ", losses)
                    + "). Xác nhận bán dưới giá vốn nếu muốn vẫn lưu.");
        }
    }

    /**
     * Sale prices of a create / update. Single sale: under the shared price, optional window. Pair: allowPair (null =
     * unchanged on update), pair sale price under 2 x the shared price, optional window. A window needs its price and
     * an end after its start.
     */
    private void applyPrices(Product product, ProductUpsertRequest request) {
        BigDecimal base = product.getPriceBase();
        BigDecimal sale = request.getSalePrice();
        if (sale != null && (sale.signum() <= 0 || sale.compareTo(base) >= 0)) {
            throw new BadRequestException("Giá giảm áo đơn phải lớn hơn 0 và nhỏ hơn giá bán " + MoneyFormat.vnd(base));
        }
        checkWindow(sale, request.getSaleStartsAt(), request.getSaleEndsAt(), "giá giảm áo đơn");
        product.setSalePrice(sale);
        product.setSaleStartsAt(sale == null ? null : request.getSaleStartsAt());
        product.setSaleEndsAt(sale == null ? null : request.getSaleEndsAt());

        if (request.getAllowPair() != null) {
            product.setAllowPair(request.getAllowPair());
        }
        BigDecimal pairPrice = request.getPairPrice();
        BigDecimal sharedPair = base.multiply(BigDecimal.TWO);
        if (pairPrice != null && (pairPrice.signum() <= 0 || pairPrice.compareTo(sharedPair) >= 0)) {
            throw new BadRequestException("Giá giảm áo cặp phải lớn hơn 0 và nhỏ hơn giá 2 áo đơn "
                    + MoneyFormat.vnd(sharedPair));
        }
        checkWindow(pairPrice, request.getPairSaleStartsAt(), request.getPairSaleEndsAt(), "giá giảm áo cặp");
        product.setPairPrice(pairPrice);
        product.setPairSaleStartsAt(pairPrice == null ? null : request.getPairSaleStartsAt());
        product.setPairSaleEndsAt(pairPrice == null ? null : request.getPairSaleEndsAt());
    }

    private static void checkWindow(BigDecimal price, LocalDateTime startsAt, LocalDateTime endsAt, String what) {
        if (price == null) {
            return;
        }
        if (startsAt != null && endsAt != null && !startsAt.isBefore(endsAt)) {
            throw new BadRequestException("Thời gian kết thúc " + what + " phải sau thời gian bắt đầu");
        }
    }

    /**
     * Creation with its first receipt: a purchase price above what one shirt sells at (single price, or its share of a
     * pair when the pair sale is on) is selling at a loss; refused unless the admin confirmed it.
     */
    private void refuseImportAboveSellingPrice(Product product, ProductUpsertRequest request) {
        if (Boolean.TRUE.equals(request.getConfirmBelowCost())) {
            return;
        }
        List<String> losses = new ArrayList<>();
        for (ProductImportRequest.Line line : request.getInitialImport().getLines()) {
            BigDecimal ownPrice = request.getVariants().stream()
                    .filter(variant -> variant.getSize() != null && variant.getColor() != null
                            && variant.getSize().trim().equalsIgnoreCase(line.getSize().trim())
                            && variant.getColor().trim().equalsIgnoreCase(line.getColor().trim()))
                    .map(VariantUpsertRequest::getPriceOverride)
                    .filter(Objects::nonNull)
                    .findFirst().orElse(null);
            ProductVariant priced = ProductVariant.builder().product(product).priceOverride(ownPrice).build();
            BigDecimal selling = pricing.single(priced).price();
            if (pricing.pairSaleActive(product)) {
                selling = selling.min(pricing.pair(priced, priced).firstShare());
            }
            if (line.getUnitCost() != null && selling.compareTo(line.getUnitCost()) < 0) {
                losses.add(line.getSize().trim() + " / " + line.getColor().trim() + ": bán " + MoneyFormat.vnd(selling)
                        + " < giá nhập " + MoneyFormat.vnd(line.getUnitCost()));
            }
        }
        if (!losses.isEmpty()) {
            throw new ConflictException(BELOW_COST + " (" + String.join("; ", losses)
                    + "). Xác nhận bán dưới giá vốn nếu muốn vẫn lưu.");
        }
    }

    @Transactional(readOnly = true)
    public DiscontinueCheck checkVariantDiscontinue(Long variantId) {
        ProductVariant variant = findVariant(variantId);
        return discontinueCheck(variant.getSku(), variant.getProduct().getProductName() + " " + variant.getSize() + " / "
                + variant.getColor(), List.of(variant));
    }

    /** false = discontinue this SKU (its stock to 0 everywhere), true = sell it again (stock stays 0). */
    public StatusChangeResult setVariantStatus(Long variantId, boolean active) {
        ProductVariant variant = findVariant(variantId);
        Product product = lockProduct(variant.getProduct().getProductId());
        Integer actor = securityUtils.getCurrentAccountId();
        if (active == Boolean.TRUE.equals(variant.getIsActive())) {
            return new StatusChangeResult(variant.getSku(), active, 0, 0, 0);
        }
        if (active) {
            if (!Boolean.TRUE.equals(product.getIsActive())) {
                throw new ConflictException("Sản phẩm " + product.getProductCode() + " đang ngừng kinh doanh, hãy kinh "
                        + "doanh lại sản phẩm trước");
            }
            variant.setIsActive(true);
            variantRepository.save(variant);
            return new StatusChangeResult(variant.getSku(), true, 0, 0, 1);
        }
        DiscontinueCheck check = discontinueCheck(variant.getSku(), variant.getSku(), List.of(variant));
        if (check.blocked()) {
            throw new ConflictException(blockedMessage(variant.getSku(), check.pendingInvoiceCodes()));
        }
        variant.setIsActive(false);
        variantRepository.save(variant);
        WriteOff writeOff = inventoryService.writeOffVariants(List.of(variant.getVariantId().intValue()),
                "Ngừng kinh doanh biến thể " + variant.getSku(), actor);
        log.info("Account {} discontinued variant {}: {} unit(s) written off", actor, variant.getSku(), writeOff.units());
        return new StatusChangeResult(variant.getSku(), false, writeOff.skuCount(), writeOff.units(), 1);
    }

    // ---------------------------------------------------------------- images

    public ProductImageResponse addImage(Long productId, ProductImageRequest request) {
        Product product = findProduct(productId);
        ProductColor color = request.getColorId() == null ? null : colorOfVariants(product, colorRepository.findById(request.getColorId())
                .orElseThrow(() -> new BadRequestException("Không tìm thấy màu #" + request.getColorId())).getColorName());
        if (color != null && Boolean.TRUE.equals(request.getIsThumbnail())) {
            throw new BadRequestException(COLOR_IMAGE_NOT_THUMBNAIL);
        }
        boolean hasActiveImage = product.getImages().stream()
                .anyMatch(image -> image.getColor() == null && Boolean.TRUE.equals(image.getIsActive()));
        boolean makeThumbnail = color == null && (Boolean.TRUE.equals(request.getIsThumbnail()) || !hasActiveImage);
        if (makeThumbnail) {
            clearThumbnail(product);
        }
        int nextOrder = product.getImages().stream()
                .mapToInt(image -> image.getDisplayOrder() == null ? 0 : image.getDisplayOrder())
                .max().orElse(-1) + 1;

        ProductImage image = ProductImage.builder()
                .product(product)
                .imageUrl(request.getImageUrl().trim())
                .color(color)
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
            if (image.getColor() != null) {
                throw new BadRequestException(COLOR_IMAGE_NOT_THUMBNAIL);
            }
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

    // ---------------------------------------------------------------- helpers

    private static final String COLOR_IMAGE_NOT_THUMBNAIL = "Ảnh đại diện phải là ảnh chính, không phải ảnh theo màu";

    /** The colour of the list with this name: the product must have a variant in it. */
    private ProductColor colorOfVariants(Product product, String name) {
        ProductColor color = colorRepository.findFirstByColorNameIgnoreCase(name.trim())
                .orElseThrow(() -> new BadRequestException("Màu \"" + name.trim() + "\" không có trong danh sách màu"));
        boolean used = product.getVariants().stream().anyMatch(variant -> variant.getColor().equalsIgnoreCase(color.getColorName()));
        if (!used) {
            throw new BadRequestException("Sản phẩm chưa có biến thể màu " + color.getColorName());
        }
        return color;
    }

    private ProductVariant createVariant(Product product, VariantUpsertRequest request) {
        ensureUniqueOption(product, request);
        String size = request.getSize().trim();
        String color = request.getColor().trim();
        String sku = SkuGenerator.skuOf(product.getProductCode(), color, size, request.getGender(),
                variantRepository::existsBySku);

        ProductVariant variant = ProductVariant.builder()
                .product(product)
                .sku(sku)
                .gender(request.getGender())
                .size(size)
                .color(color)
                .priceOverride(request.getPriceOverride())
                .weightG(request.getWeightG() != null ? request.getWeightG() : 300)
                .isActive(Boolean.TRUE.equals(product.getIsActive()))
                .build();
        variant = variantRepository.saveAndFlush(variant);
        product.getVariants().add(variant);
        return variant;
    }

    private DiscontinueCheck discontinueCheck(String code, String name, Collection<ProductVariant> variants) {
        List<String> pending = productQuery.pendingInvoiceCodes(variants.stream().map(ProductVariant::getVariantId).toList());
        WriteOff stock = inventoryService.stockOfVariants(variantIds(variants));
        return new DiscontinueCheck(code, name, stock.skuCount(), stock.units(), pending, !pending.isEmpty());
    }

    private static String blockedMessage(String code, List<String> pendingInvoiceCodes) {
        return "Chưa thể ngừng kinh doanh " + code + ": còn " + pendingInvoiceCodes.size() + " đơn online chưa xác nhận ("
                + String.join(", ", pendingInvoiceCodes) + "). Hãy xác nhận hoặc huỷ các đơn này trước";
    }

    private static List<Integer> variantIds(Collection<ProductVariant> variants) {
        return variants.stream().map(variant -> variant.getVariantId().intValue()).toList();
    }

    /** A product cannot have two variants with the same size + color, also when one of them is discontinued. */
    private void ensureUniqueOption(Product product, VariantUpsertRequest request) {
        boolean duplicate = product.getVariants().stream()
                .anyMatch(existing -> existing.getSize().equalsIgnoreCase(request.getSize().trim())
                        && existing.getColor().equalsIgnoreCase(request.getColor().trim()));
        if (duplicate) {
            throw new ConflictException("Sản phẩm đã có biến thể " + request.getSize().trim() + " / "
                    + request.getColor().trim());
        }
    }

    private static void refuseWhenDiscontinued(Product product) {
        if (!Boolean.TRUE.equals(product.getIsActive())) {
            throw new ConflictException("Sản phẩm " + product.getProductCode() + " đang ngừng kinh doanh, hãy kinh doanh "
                    + "lại trước khi thêm biến thể");
        }
    }

    private void refuseDuplicateName(String name, Long productId) {
        productRepository.findOtherWithName(name, productId).ifPresent(other -> {
            throw new ConflictException(duplicateNameMessage(other));
        });
    }

    private static String duplicateNameMessage(Product other) {
        return "Tên sản phẩm đã tồn tại: " + other.getProductCode() + " · " + other.getProductName();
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
                throw new ConflictException("Slug " + base + " đã được dùng cho sản phẩm khác");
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
        return productMapper.toVariant(variant, productMapper.levelsByVariantId(List.of(variant))
                .getOrDefault(variant.getVariantId(), InventoryService.StockLevel.NONE), false);
    }

    private Product findProduct(Long productId) {
        return productRepository.findById(productId)
                .filter(product -> product.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy sản phẩm"));
    }

    /** The product row locked until the end of the transaction (status changes are serialized). */
    private Product lockProduct(Long productId) {
        Product product = findProduct(productId);
        entityManager.lock(product, LockModeType.PESSIMISTIC_WRITE);
        return product;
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
