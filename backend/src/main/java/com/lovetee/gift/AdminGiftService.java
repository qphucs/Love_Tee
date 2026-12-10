package com.lovetee.gift;

import com.lovetee.category.Category;
import com.lovetee.category.CategoryRepository;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.search.KeywordSearch;
import com.lovetee.common.util.Paging;
import com.lovetee.common.util.SlugUtils;
import com.lovetee.gift.GiftDtos.GiftResponse;
import com.lovetee.gift.GiftDtos.GiftUpsertRequest;
import com.lovetee.inventory.dto.StockDtos.StockRow;
import com.lovetee.inventory.repository.StockQuery;
import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductImage;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.product.repository.AdminProductQuery;
import com.lovetee.product.repository.ProductRepository;
import com.lovetee.product.repository.ProductVariantRepository;
import com.lovetee.product.service.ProductMapper;
import com.lovetee.product.service.ProductNames;
import com.lovetee.product.service.SkuGenerator;
import com.lovetee.voucher.entity.Voucher;
import com.lovetee.voucher.repository.VoucherRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * "Quà tặng": gift items of the gift vouchers. A gift is a product with is_gift = 1 in the hidden gift category and
 * one SKU (size F, colour "Mặc định", price 0). It is stocked with the normal receipts (cost price), held / taken /
 * put back with the invoices like any SKU, and never sold on its own (shop, cart, counter and campaigns leave it out).
 */
@Service
@RequiredArgsConstructor
@Transactional
public class AdminGiftService {

    static final String SIZE = "F";
    static final String COLOR = "Mặc định";
    static final String GENDER = "unisex";
    static final int DEFAULT_WEIGHT_G = 100;

    private final ProductRepository productRepository;
    private final ProductVariantRepository variantRepository;
    private final CategoryRepository categoryRepository;
    private final VoucherRepository voucherRepository;
    private final StockQuery stockQuery;
    private final AdminProductQuery productQuery;
    private final ProductMapper productMapper;
    private final EntityManager entityManager;
    private final Clock clock;

    /** status: active | inactive (null = all); newest first. */
    @Transactional(readOnly = true)
    public PageResponse<GiftResponse> search(String keyword, String status, int page, int size) {
        Specification<Product> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.isTrue(root.get("isGift")));
            predicates.add(cb.isNull(root.get("deletedAt")));
            if (keyword != null && !keyword.isBlank()) {
                predicates.add(KeywordSearch.anyContains(cb, keyword, root.get("productName"), root.get("productCode")));
            }
            if ("active".equalsIgnoreCase(status)) {
                predicates.add(cb.isTrue(root.get("isActive")));
            } else if ("inactive".equalsIgnoreCase(status)) {
                predicates.add(cb.isFalse(root.get("isActive")));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
        Page<Product> result = productRepository.findAll(spec,
                Paging.of(page, size, Sort.by(Sort.Direction.DESC, "productId")));
        Map<Integer, List<String>> vouchers = vouchersOf(result.getContent());
        return PageResponse.from(result, product -> toResponse(product, vouchers));
    }

    /** Gifts switched on, for the gift picker of the voucher form. */
    @Transactional(readOnly = true)
    public List<GiftResponse> options() {
        return search(null, "active", 0, 200).getContent();
    }

    @Transactional(readOnly = true)
    public GiftResponse get(Long productId) {
        Product product = find(productId);
        return toResponse(product, vouchersOf(List.of(product)));
    }

    public GiftResponse create(GiftUpsertRequest request) {
        String name = ProductNames.clean(request.getName());
        refuseDuplicateName(name, null);
        Category category = categoryRepository.findBySlug(Category.GIFT_SLUG)
                .orElseThrow(() -> new ConflictException("Thiếu danh mục quà tặng, hãy chạy migration 029"));
        LocalDateTime now = LocalDateTime.now(clock);
        Product product = Product.builder()
                .categoryId(category.getCategoryId().longValue())
                .category(category)
                .productName(name)
                .slug(slugOf(name))
                .description(blankToNull(request.getDescription()))
                .priceBase(BigDecimal.ZERO)
                .isGift(true)
                .isActive(true)
                .createdAt(now)
                .updatedAt(now)
                .build();
        // the generated product_code is read back after the insert (it prefixes the SKU)
        product = productRepository.saveAndFlush(product);
        ProductVariant variant = ProductVariant.builder()
                .product(product)
                .sku(SkuGenerator.skuOf(product.getProductCode(), COLOR, SIZE, GENDER, variantRepository::existsBySku))
                .gender(GENDER)
                .size(SIZE)
                .color(COLOR)
                .weightG(request.getWeightG() == null ? DEFAULT_WEIGHT_G : request.getWeightG())
                .isActive(true)
                .build();
        product.getVariants().add(variantRepository.saveAndFlush(variant));
        product.getImages().add(ProductImage.builder().product(product).imageUrl(request.getImageUrl().trim())
                .isThumbnail(true).displayOrder(0).isActive(true).build());
        return toResponse(productRepository.saveAndFlush(product), Map.of());
    }

    public GiftResponse update(Long productId, GiftUpsertRequest request) {
        Product product = find(productId);
        String name = ProductNames.clean(request.getName());
        refuseDuplicateName(name, productId);
        if (!name.equals(product.getProductName())) {
            product.setProductName(name);
            product.setSlug(slugOf(name));
        }
        product.setDescription(blankToNull(request.getDescription()));
        product.setUpdatedAt(LocalDateTime.now(clock));
        variantOf(product).setWeightG(request.getWeightG() == null ? DEFAULT_WEIGHT_G : request.getWeightG());
        String imageUrl = request.getImageUrl().trim();
        ProductImage thumbnail = product.getImages().stream().filter(image -> Boolean.TRUE.equals(image.getIsThumbnail()))
                .findFirst().orElse(null);
        if (thumbnail == null) {
            product.getImages().add(ProductImage.builder().product(product).imageUrl(imageUrl).isThumbnail(true)
                    .displayOrder(0).isActive(true).build());
        } else {
            thumbnail.setImageUrl(imageUrl);
        }
        Product saved = productRepository.saveAndFlush(product);
        return toResponse(saved, vouchersOf(List.of(saved)));
    }

    /**
     * Switching a gift off: refused while a gift voucher on now or later hands it over (switch the voucher off or give
     * it another gift first) or an online order waiting for confirmation holds it.
     */
    public GiftResponse setStatus(Long productId, boolean active) {
        Product product = find(productId);
        entityManager.lock(product, LockModeType.PESSIMISTIC_WRITE);
        ProductVariant variant = variantOf(product);
        if (!active && Boolean.TRUE.equals(product.getIsActive())) {
            List<String> codes = voucherCodes(variant);
            if (!codes.isEmpty()) {
                throw new ConflictException("Quà đang là quà tặng của voucher " + String.join(", ", codes)
                        + ". Hãy tắt voucher hoặc đổi quà của voucher trước.");
            }
            List<String> pending = productQuery.pendingInvoiceCodes(List.of(variant.getVariantId()));
            if (!pending.isEmpty()) {
                throw new ConflictException("Quà đang được giữ cho đơn chờ xác nhận: " + String.join(", ", pending)
                        + ". Hãy xử lý các đơn này trước.");
            }
        }
        product.setIsActive(active);
        variant.setIsActive(active);
        product.setUpdatedAt(LocalDateTime.now(clock));
        Product saved = productRepository.saveAndFlush(product);
        return toResponse(saved, vouchersOf(List.of(saved)));
    }

    // ---------------------------------------------------------------- helpers

    private Product find(Long productId) {
        return productRepository.findById(productId)
                .filter(product -> Boolean.TRUE.equals(product.getIsGift()) && product.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy quà tặng"));
    }

    private static ProductVariant variantOf(Product product) {
        return product.getVariants().stream().findFirst()
                .orElseThrow(() -> new ConflictException("Quà tặng " + product.getProductCode() + " chưa có SKU"));
    }

    private void refuseDuplicateName(String name, Long productId) {
        productRepository.findOtherWithName(name, productId).ifPresent(other -> {
            throw new ConflictException("Tên đã được dùng: " + other.getProductCode() + " · " + other.getProductName());
        });
    }

    private String slugOf(String name) {
        String base = "qua-tang-" + SlugUtils.toSlug(name);
        String candidate = base;
        int suffix = 2;
        while (productRepository.existsBySlug(candidate)) {
            candidate = base + "-" + suffix++;
        }
        return candidate;
    }

    private List<String> voucherCodes(ProductVariant variant) {
        return voucherRepository.findActiveWithGift(List.of(variant.getVariantId().intValue()), LocalDateTime.now(clock))
                .stream().map(Voucher::getCode).sorted().toList();
    }

    /** Codes of the gift vouchers on now or later, by gift variant. */
    private Map<Integer, List<String>> vouchersOf(List<Product> products) {
        List<Integer> variantIds = products.stream().flatMap(product -> product.getVariants().stream())
                .map(variant -> variant.getVariantId().intValue()).toList();
        if (variantIds.isEmpty()) {
            return Map.of();
        }
        return voucherRepository.findActiveWithGift(variantIds, LocalDateTime.now(clock)).stream()
                .collect(Collectors.groupingBy(Voucher::getGiftVariantId,
                        Collectors.mapping(Voucher::getCode, Collectors.toList())));
    }

    private GiftResponse toResponse(Product product, Map<Integer, List<String>> vouchers) {
        ProductVariant variant = product.getVariants().stream().findFirst().orElse(null);
        StockRow stock = variant == null ? null : stockQuery.findOne(variant.getVariantId().intValue()).orElse(null);
        int onHand = stock == null ? 0 : stock.stock();
        BigDecimal cost = variant == null || variant.getCostPrice() == null ? BigDecimal.ZERO
                : variant.getCostPrice().setScale(0, RoundingMode.HALF_UP);
        return new GiftResponse(product.getProductId(), product.getProductCode(),
                variant == null ? null : variant.getVariantId().intValue(), variant == null ? null : variant.getSku(),
                product.getProductName(), product.getDescription(), productMapper.thumbnailUrlOf(product),
                variant == null ? null : variant.getWeightG(), Boolean.TRUE.equals(product.getIsActive()), onHand,
                stock == null ? 0 : stock.reserved(), stock == null ? 0 : stock.available(), cost,
                cost.multiply(BigDecimal.valueOf(onHand)),
                variant == null ? List.of() : vouchers.getOrDefault(variant.getVariantId().intValue(), List.of()),
                product.getCreatedAt());
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
