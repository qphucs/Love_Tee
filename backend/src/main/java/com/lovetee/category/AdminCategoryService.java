package com.lovetee.category;

import com.lovetee.category.dto.CategoryResponse;
import com.lovetee.category.dto.CategoryUpsertRequest;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.util.SlugUtils;
import com.lovetee.product.repository.ProductRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/** Admin category management. Categories are hidden with is_active = false, never deleted. */
@Service
@RequiredArgsConstructor
@Transactional
public class AdminCategoryService {

    private final CategoryRepository categoryRepository;
    private final ProductRepository productRepository;

    /** The category list is small, so filtering is done in memory. status: active | inactive | empty. */
    @Transactional(readOnly = true)
    public List<CategoryResponse> getCategories(String keyword, String status) {
        List<Category> categories = categoryRepository.findAllByOrderByCategoryNameAsc();
        Map<Integer, String> names = categories.stream()
                .collect(Collectors.toMap(Category::getCategoryId, Category::getCategoryName));
        Map<Integer, Long> productCounts = productCountByCategory();
        String search = keyword == null ? "" : keyword.trim().toLowerCase(Locale.ROOT);

        return categories.stream()
                .filter(category -> search.isEmpty()
                        || category.getCategoryName().toLowerCase(Locale.ROOT).contains(search)
                        || category.getSlug().contains(search))
                .filter(category -> !"active".equalsIgnoreCase(status) || Boolean.TRUE.equals(category.getIsActive()))
                .filter(category -> !"inactive".equalsIgnoreCase(status) || !Boolean.TRUE.equals(category.getIsActive()))
                .map(category -> toResponse(category, names, productCounts))
                .toList();
    }

    @Transactional(readOnly = true)
    public CategoryResponse getCategory(Integer categoryId) {
        Category category = findCategory(categoryId);
        return toResponse(category, parentNameMap(category), productCountByCategory());
    }

    public CategoryResponse createCategory(CategoryUpsertRequest request) {
        String name = request.getCategoryName().trim();
        if (categoryRepository.existsByCategoryNameIgnoreCase(name)) {
            throw new BadRequestException("Danh mục \"" + name + "\" đã tồn tại");
        }
        Category category = new Category();
        category.setCategoryName(name);
        category.setSlug(resolveSlug(request.getSlug(), name, null));
        category.setParentId(validParentId(request.getParentId(), null));
        category.setIsActive(request.getIsActive() == null || request.getIsActive());
        category = categoryRepository.save(category);
        return toResponse(category, parentNameMap(category), productCountByCategory());
    }

    public CategoryResponse updateCategory(Integer categoryId, CategoryUpsertRequest request) {
        Category category = findCategory(categoryId);
        String name = request.getCategoryName().trim();
        if (categoryRepository.existsByCategoryNameIgnoreCaseAndCategoryIdNot(name, categoryId)) {
            throw new BadRequestException("Danh mục \"" + name + "\" đã tồn tại");
        }
        category.setCategoryName(name);
        category.setSlug(resolveSlug(request.getSlug(), name, categoryId));
        category.setParentId(validParentId(request.getParentId(), categoryId));
        if (request.getIsActive() != null) {
            category.setIsActive(request.getIsActive());
        }
        category = categoryRepository.save(category);
        return toResponse(category, parentNameMap(category), productCountByCategory());
    }

    /** Hiding a category also hides its products from the shop (see ProductSpecifications). */
    public CategoryResponse updateStatus(Integer categoryId, boolean isActive) {
        Category category = findCategory(categoryId);
        category.setIsActive(isActive);
        category = categoryRepository.save(category);
        return toResponse(category, parentNameMap(category), productCountByCategory());
    }

    private Integer validParentId(Integer parentId, Integer currentCategoryId) {
        if (parentId == null) {
            return null;
        }
        if (parentId.equals(currentCategoryId)) {
            throw new BadRequestException("Danh mục cha không thể là chính nó");
        }
        Map<Integer, Category> all = categoryRepository.findAll().stream()
                .collect(Collectors.toMap(Category::getCategoryId, Function.identity()));
        if (!all.containsKey(parentId)) {
            throw new BadRequestException("Danh mục cha không tồn tại");
        }
        // Walk up from the new parent: reaching the current category would create a loop.
        Set<Integer> visited = new HashSet<>();
        Integer cursor = parentId;
        while (cursor != null && visited.add(cursor)) {
            if (cursor.equals(currentCategoryId)) {
                throw new BadRequestException("Không thể chọn danh mục con làm danh mục cha");
            }
            Category parent = all.get(cursor);
            cursor = parent != null ? parent.getParentId() : null;
        }
        return parentId;
    }

    private String resolveSlug(String requestedSlug, String name, Integer currentCategoryId) {
        boolean requested = requestedSlug != null && !requestedSlug.isBlank();
        String base = requested ? requestedSlug.trim() : SlugUtils.toSlug(name);
        if (base.isEmpty()) {
            throw new BadRequestException("Không tạo được slug từ tên danh mục, vui lòng nhập slug");
        }
        if (requested) {
            if (isSlugTaken(base, currentCategoryId)) {
                throw new BadRequestException("Slug " + base + " đã được dùng cho danh mục khác");
            }
            return base;
        }
        String candidate = base;
        int suffix = 2;
        while (isSlugTaken(candidate, currentCategoryId)) {
            candidate = base + "-" + suffix++;
        }
        return candidate;
    }

    private boolean isSlugTaken(String slug, Integer currentCategoryId) {
        return currentCategoryId == null
                ? categoryRepository.existsBySlug(slug)
                : categoryRepository.existsBySlugAndCategoryIdNot(slug, currentCategoryId);
    }

    private Map<Integer, Long> productCountByCategory() {
        Map<Integer, Long> counts = new HashMap<>();
        for (Object[] row : productRepository.countProductsByCategory()) {
            counts.put(((Number) row[0]).intValue(), ((Number) row[1]).longValue());
        }
        return counts;
    }

    private Map<Integer, String> parentNameMap(Category category) {
        if (category.getParentId() == null) {
            return Map.of();
        }
        return categoryRepository.findById(category.getParentId())
                .map(parent -> Map.of(parent.getCategoryId(), parent.getCategoryName()))
                .orElse(Map.of());
    }

    private CategoryResponse toResponse(Category category, Map<Integer, String> names, Map<Integer, Long> productCounts) {
        CategoryResponse response = CategoryResponse.from(category);
        response.setParentName(category.getParentId() != null ? names.get(category.getParentId()) : null);
        response.setProductCount(productCounts.getOrDefault(category.getCategoryId(), 0L));
        return response;
    }

    private Category findCategory(Integer categoryId) {
        return categoryRepository.findById(categoryId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy danh mục"));
    }
}
