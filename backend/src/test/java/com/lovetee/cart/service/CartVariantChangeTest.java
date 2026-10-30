package com.lovetee.cart.service;

import com.lovetee.cart.dto.CartItemResponse;
import com.lovetee.cart.dto.UpdateCartItemRequest;
import com.lovetee.cart.entity.CartItem;
import com.lovetee.cart.repository.CartItemRepository;
import com.lovetee.category.Category;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductBundle;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.product.repository.ProductBundleRepository;
import com.lovetee.product.repository.ProductVariantRepository;
import com.lovetee.product.service.ProductMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.*;

/** A cart line can move to another colour / size of the same product; the same variant twice becomes one line. */
class CartVariantChangeTest {

    private static final long CUSTOMER = 7L;

    private final CartItemRepository repository = mock(CartItemRepository.class);
    private final ProductVariantRepository variantRepository = mock(ProductVariantRepository.class);
    private final ProductMapper productMapper = mock(ProductMapper.class);
    private final CartService service = new CartService(repository, variantRepository, mock(ProductBundleRepository.class), productMapper);

    private ProductVariant black;
    private ProductVariant white;
    private ProductVariant otherProduct;
    private CartItem line;

    private static ProductVariant variant(long id, Product product, String color, String size) {
        return ProductVariant.builder().variantId(id).product(product).color(color).size(size).sku("SKU" + id).isActive(true).build();
    }

    @BeforeEach
    void setUp() {
        Category category = Category.builder().categoryId(1).categoryName("Áo").isActive(true).build();
        Product shirt = Product.builder().productId(1L).productName("Áo Sweater").priceBase(new BigDecimal("250000"))
                .isActive(true).category(category).build();
        Product hoodie = Product.builder().productId(2L).productName("Hoodie").priceBase(new BigDecimal("450000"))
                .isActive(true).category(category).build();
        black = variant(101, shirt, "Đen", "M");
        white = variant(102, shirt, "Trắng", "S");
        otherProduct = variant(201, hoodie, "Đen", "M");
        line = CartItem.builder().cartItemId(10L).customerId(CUSTOMER).variant(black).quantity(1).build();

        when(repository.findByCartItemIdAndCustomerId(10L, CUSTOMER)).thenReturn(Optional.of(line));
        when(repository.findByCustomerIdAndVariant_VariantId(eq(CUSTOMER), anyLong())).thenReturn(Optional.empty());
        when(repository.save(any(CartItem.class))).thenAnswer(call -> call.getArgument(0));
        when(variantRepository.findById(102L)).thenReturn(Optional.of(white));
        when(variantRepository.findById(201L)).thenReturn(Optional.of(otherProduct));
        when(productMapper.availableByVariantId(anyList())).thenReturn(Map.of(101L, 10, 102L, 10, 201L, 10));
    }

    private static UpdateCartItemRequest request(int quantity, Long variantId) {
        return UpdateCartItemRequest.builder().quantity(quantity).variantId(variantId).build();
    }

    @Test
    void theLineMovesToTheOtherColourAndSize() {
        CartItemResponse response = service.updateItem(CUSTOMER, 10L, request(2, 102L));

        assertThat(line.getVariant()).isSameAs(white);
        assertThat(line.getQuantity()).isEqualTo(2);
        assertThat(response.getCartItemId()).isEqualTo(10L);
        assertThat(response.getVariantId()).isEqualTo(102L);
        assertThat(response.getProductId()).isEqualTo(1L);
        verify(repository, never()).delete(any(CartItem.class));
    }

    @Test
    void aVariantAlreadyInTheCartAbsorbsTheLine() {
        CartItem existing = CartItem.builder().cartItemId(11L).customerId(CUSTOMER).variant(white).quantity(1).build();
        when(repository.findByCustomerIdAndVariant_VariantId(CUSTOMER, 102L)).thenReturn(Optional.of(existing));

        CartItemResponse response = service.updateItem(CUSTOMER, 10L, request(2, 102L));

        assertThat(existing.getQuantity()).isEqualTo(3);
        assertThat(response.getCartItemId()).isEqualTo(11L);
        verify(repository).delete(line);
    }

    @Test
    void mergingStillRespectsTheStock() {
        CartItem existing = CartItem.builder().cartItemId(11L).customerId(CUSTOMER).variant(white).quantity(9).build();
        when(repository.findByCustomerIdAndVariant_VariantId(CUSTOMER, 102L)).thenReturn(Optional.of(existing));

        assertThatThrownBy(() -> service.updateItem(CUSTOMER, 10L, request(2, 102L)))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("Chỉ còn 10");
        assertThat(existing.getQuantity()).isEqualTo(9);
        verify(repository, never()).delete(any(CartItem.class));
    }

    @Test
    void theNewVariantMustHaveEnoughStock() {
        when(productMapper.availableByVariantId(anyList())).thenReturn(Map.of(101L, 10, 102L, 1));

        assertThatThrownBy(() -> service.updateItem(CUSTOMER, 10L, request(2, 102L)))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("Chỉ còn 1");
        assertThat(line.getVariant()).isSameAs(black);
        assertThat(line.getQuantity()).isEqualTo(1);
    }

    @Test
    void aVariantOfAnotherProductIsRefused() {
        assertThatThrownBy(() -> service.updateItem(CUSTOMER, 10L, request(1, 201L)))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("cùng một sản phẩm");
        assertThat(line.getVariant()).isSameAs(black);
    }

    @Test
    void withoutVariantIdOnlyTheQuantityChanges() {
        service.updateItem(CUSTOMER, 10L, request(4, null));
        assertThat(line.getVariant()).isSameAs(black);
        assertThat(line.getQuantity()).isEqualTo(4);

        // the same variant sent again is just a quantity change too
        service.updateItem(CUSTOMER, 10L, request(5, 101L));
        assertThat(line.getVariant()).isSameAs(black);
        assertThat(line.getQuantity()).isEqualTo(5);
        verify(variantRepository, never()).findById(101L);
    }

    @Test
    void aBundleLineHasNoColourOrSize() {
        ProductBundle bundle = ProductBundle.builder().bundleId(1L).bundleName("Set đôi").bundlePrice(new BigDecimal("500000")).build();
        CartItem bundleLine = CartItem.builder().cartItemId(12L).customerId(CUSTOMER).bundle(bundle).quantity(1).build();
        when(repository.findByCartItemIdAndCustomerId(12L, CUSTOMER)).thenReturn(Optional.of(bundleLine));

        assertThatThrownBy(() -> service.updateItem(CUSTOMER, 12L, request(1, 102L)))
                .isInstanceOf(BadRequestException.class);
    }
}
