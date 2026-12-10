package com.lovetee.product.service;

import com.lovetee.category.CategoryTree;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.PageResponse;
import com.lovetee.product.dto.ProductDetailResponse;
import com.lovetee.product.dto.ProductSearchCriteria;
import com.lovetee.product.dto.ProductSummaryResponse;
import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.product.repository.ProductRepository;
import com.lovetee.product.repository.ProductSpecifications;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;

/** Public catalogue: guests and customers only see active, not deleted products and active variants. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ProductService {

    private static final int MAX_PAGE_SIZE = 100;

    private final ProductRepository productRepository;
    private final ProductMapper productMapper;
    private final CategoryTree categoryTree;
    private final ProductPricing pricing;

    public PageResponse<ProductSummaryResponse> searchProducts(ProductSearchCriteria criteria, int page, int pageSize) {
        // a category shows the products of its sub-categories too
        criteria.setCategoryIds(categoryTree.withDescendants(criteria.getCategoryId()));
        criteria.setNow(pricing.now());
        PageRequest pageRequest = PageRequest.of(Math.max(page, 0), Math.min(Math.max(pageSize, 1), MAX_PAGE_SIZE),
                ProductSpecifications.sortOf(criteria.getSort()));
        Page<Product> products = productRepository.findAll(ProductSpecifications.matching(criteria, true), pageRequest);

        List<ProductVariant> pageVariants = products.getContent().stream()
                .flatMap(product -> productMapper.variantsOf(product, true).stream())
                .toList();
        Map<Long, Integer> stock = productMapper.availableByVariantId(pageVariants);

        return PageResponse.from(products, product -> productMapper.toSummary(product, true, stock));
    }

    public ProductDetailResponse getProduct(Long productId) {
        Product product = productRepository.findById(productId)
                .filter(found -> Boolean.TRUE.equals(found.getIsActive()) && found.getDeletedAt() == null
                        && !Boolean.TRUE.equals(found.getIsGift())
                        && found.getCategory() != null && Boolean.TRUE.equals(found.getCategory().getIsActive()))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy sản phẩm"));
        return productMapper.toDetail(product, true);
    }
}
