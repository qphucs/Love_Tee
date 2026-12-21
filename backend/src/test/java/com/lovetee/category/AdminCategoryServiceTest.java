package com.lovetee.category;

import com.lovetee.category.dto.CategoryUpsertRequest;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.product.repository.ProductRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** A category with products on sale or active sub-categories stays on; no loops; a new category needs an image. */
class AdminCategoryServiceTest {

    private final CategoryRepository repository = mock(CategoryRepository.class);
    private final ProductRepository productRepository = mock(ProductRepository.class);
    private final AdminCategoryService service = new AdminCategoryService(repository, productRepository);
    private Category parent;
    private Category child;

    @BeforeEach
    void setUp() {
        parent = Category.builder().categoryId(1).categoryName("Áo đôi").slug("ao-doi").isActive(true).build();
        child = Category.builder().categoryId(2).categoryName("Áo thun đôi").slug("ao-thun-doi").parentId(1).isActive(true).build();
        when(repository.findById(1)).thenReturn(Optional.of(parent));
        when(repository.findById(2)).thenReturn(Optional.of(child));
        when(repository.findAll()).thenReturn(List.of(parent, child));
        when(repository.saveAndFlush(any(Category.class))).thenAnswer(call -> call.getArgument(0));
    }

    @Test
    void productsOnSaleAndActiveChildrenKeepACategoryOn() {
        when(productRepository.countByCategoryIdAndIsActiveTrueAndDeletedAtIsNull(1L)).thenReturn(3L);
        when(repository.countByParentIdAndIsActiveTrue(1)).thenReturn(1L);

        assertThatThrownBy(() -> service.updateStatus(1, false))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("3 sản phẩm đang bán").hasMessageContaining("1 danh mục con");
        assertThat(parent.getIsActive()).isTrue();
    }

    @Test
    void anEmptyCategoryCanBeTurnedOff() {
        service.updateStatus(2, false);
        assertThat(child.getIsActive()).isFalse();
    }

    @Test
    void aChildCannotBeOnWhileItsParentIsOff() {
        child.setIsActive(false);
        parent.setIsActive(false);

        assertThatThrownBy(() -> service.updateStatus(2, true))
                .isInstanceOf(ConflictException.class).hasMessageContaining("Áo đôi");
    }

    @Test
    void aCategoryCannotBeMovedUnderItsOwnChild() {
        CategoryUpsertRequest request = new CategoryUpsertRequest();
        request.setCategoryName("Áo đôi");
        request.setParentId(2);

        assertThatThrownBy(() -> service.updateCategory(1, request)).isInstanceOf(BadRequestException.class);
    }

    @Test
    void onlyATopLevelCategoryCanBeAParent() {
        Category other = Category.builder().categoryId(3).categoryName("Hoodie").slug("hoodie").isActive(true).build();
        when(repository.findById(3)).thenReturn(Optional.of(other));
        CategoryUpsertRequest request = new CategoryUpsertRequest();
        request.setCategoryName("Hoodie");
        request.setParentId(2);

        assertThatThrownBy(() -> service.updateCategory(3, request))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("cấp cao nhất");
        assertThat(other.getParentId()).isNull();
    }

    @Test
    void aCategoryWithSubCategoriesStaysAtTheTop() {
        Category other = Category.builder().categoryId(3).categoryName("Hoodie").slug("hoodie").isActive(true).build();
        when(repository.findById(3)).thenReturn(Optional.of(other));
        when(repository.countByParentId(1)).thenReturn(1L);
        CategoryUpsertRequest request = new CategoryUpsertRequest();
        request.setCategoryName("Áo đôi");
        request.setParentId(3);

        assertThatThrownBy(() -> service.updateCategory(1, request))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("1 danh mục con");
        assertThat(parent.getParentId()).isNull();
    }

    @Test
    void aTopLevelCategoryWithoutChildrenCanMoveUnderAnother() {
        Category other = Category.builder().categoryId(3).categoryName("Hoodie").slug("hoodie").isActive(true).build();
        when(repository.findById(3)).thenReturn(Optional.of(other));
        when(repository.findAll()).thenReturn(List.of(parent, child, other));
        CategoryUpsertRequest request = new CategoryUpsertRequest();
        request.setCategoryName("Hoodie");
        request.setParentId(1);

        service.updateCategory(3, request);
        assertThat(other.getParentId()).isEqualTo(1);
    }

    @Test
    void aNewCategoryNeedsNoImage() {
        CategoryUpsertRequest request = new CategoryUpsertRequest();
        request.setCategoryName("Quà tặng");
        when(repository.saveAndFlush(any(Category.class))).thenAnswer(call -> {
            Category saved = call.getArgument(0);
            saved.setCategoryId(9);
            return saved;
        });

        assertThat(service.createCategory(request).getCategoryName()).isEqualTo("Quà tặng");
    }
}
