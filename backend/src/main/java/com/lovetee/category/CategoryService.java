package com.lovetee.category;

import com.lovetee.category.dto.CategoryResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CategoryService {

    private final CategoryRepository categoryRepository;

    /** Categories shown on the shop: active ones only. */
    public List<CategoryResponse> getActiveCategories() {
        return categoryRepository.findByIsActiveTrueOrderByCategoryNameAsc().stream()
                .filter(category -> !category.isGiftCategory())
                .map(CategoryResponse::from)
                .toList();
    }
}
