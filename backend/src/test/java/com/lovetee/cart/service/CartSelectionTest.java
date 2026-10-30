package com.lovetee.cart.service;

import com.lovetee.cart.dto.CartResponse;
import com.lovetee.cart.entity.CartItem;
import com.lovetee.cart.repository.CartItemRepository;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.product.entity.ProductBundle;
import com.lovetee.product.repository.ProductBundleRepository;
import com.lovetee.product.repository.ProductVariantRepository;
import com.lovetee.product.service.ProductMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** The checkout works on the ticked cart lines only: the others are neither counted nor ordered. */
class CartSelectionTest {

    private static final long CUSTOMER = 7L;

    private final CartItemRepository repository = mock(CartItemRepository.class);
    private final CartService service = new CartService(repository, mock(ProductVariantRepository.class),
            mock(ProductBundleRepository.class), mock(ProductMapper.class));
    private CartItem first;
    private CartItem second;

    @BeforeEach
    void setUp() {
        ProductBundle bundle = ProductBundle.builder().bundleId(1L).bundleName("Set đôi").bundlePrice(new BigDecimal("250000")).build();
        first = CartItem.builder().cartItemId(10L).customerId(CUSTOMER).bundle(bundle).quantity(2).build();
        second = CartItem.builder().cartItemId(11L).customerId(CUSTOMER).bundle(bundle).quantity(1).build();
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
