package com.lovetee.cart.service;

import com.lovetee.cart.dto.CartResponse;
import com.lovetee.cart.entity.CartItem;
import com.lovetee.cart.repository.CartItemRepository;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.category.Category;
import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.product.repository.ProductVariantRepository;
import com.lovetee.product.service.ProductMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** The checkout works on the ticked cart lines only: the others are neither counted nor ordered. */
class CartSelectionTest {

    private static final long CUSTOMER = 7L;

    private final CartItemRepository repository = mock(CartItemRepository.class);
    private final ProductMapper mapper = mock(ProductMapper.class);
    private final CartService service = new CartService(repository, mock(ProductVariantRepository.class), mapper,
            new CartLinePricing(new com.lovetee.product.service.ProductPricing(java.time.Clock.systemDefaultZone())));
    private CartItem first;
    private CartItem second;

    @BeforeEach
    void setUp() {
        Category category = Category.builder().categoryId(1).categoryName("Áo").isActive(true).build();
        Product product = Product.builder().productId(1L).productName("Áo đôi").priceBase(new BigDecimal("250000")).isActive(true).category(category).build();
        ProductVariant variant = ProductVariant.builder().variantId(100L).product(product).size("M").color("Đen").sku("SKU").isActive(true).build();
        when(mapper.availableByVariantId(any())).thenReturn(Map.of(100L, 50));
        first = CartItem.builder().cartItemId(10L).customerId(CUSTOMER).variant(variant).quantity(2).build();
        second = CartItem.builder().cartItemId(11L).customerId(CUSTOMER).variant(variant).quantity(1).build();
        when(repository.findByCustomerIdOrderByUpdatedAtDesc(CUSTOMER)).thenReturn(List.of(first, second));
    }

    @Test
    void noIdsMeansTheWholeCart() {
        assertThat(service.selectItems(CUSTOMER, null)).containsExactly(first, second);
        assertThat(service.getCart(CUSTOMER).getSubtotalAmount()).isEqualByComparingTo("750000");
    }

    @Test
    void onlyTheTickedLinesAreSelectedAndCounted() {
        assertThat(service.selectItems(CUSTOMER, List.of(11L))).containsExactly(second);

        CartResponse cart = service.getCart(CUSTOMER, List.of(11L));
        assertThat(cart.getItems()).hasSize(1);
        assertThat(cart.getSubtotalAmount()).isEqualByComparingTo("250000");
    }

    @Test
    void nothingTickedIsRefusedInsteadOfOrderingEverything() {
        assertThatThrownBy(() -> service.selectItems(CUSTOMER, List.of()))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("chọn ít nhất một sản phẩm");
    }

    @Test
    void aLineOfAnotherCartOrAlreadyGoneIsRefused() {
        assertThatThrownBy(() -> service.selectItems(CUSTOMER, List.of(10L, 99L)))
                .isInstanceOf(ConflictException.class).hasMessageContaining("tải lại giỏ hàng");
    }

    @Test
    void duplicatedIdsCountOnce() {
        assertThat(service.selectItems(CUSTOMER, List.of(10L, 10L))).containsExactly(first);
    }
}
