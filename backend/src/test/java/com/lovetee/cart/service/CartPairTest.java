package com.lovetee.cart.service;

import com.lovetee.cart.dto.AddPairToCartRequest;
import com.lovetee.cart.dto.CartItemResponse;
import com.lovetee.cart.dto.CartResponse;
import com.lovetee.cart.dto.UpdateCartItemRequest;
import com.lovetee.cart.entity.CartItem;
import com.lovetee.cart.repository.CartItemRepository;
import com.lovetee.category.Category;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.product.repository.ProductVariantRepository;
import com.lovetee.product.service.ProductMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** A pair: two lines in one group, the pair price shared between them, one quantity, in and out of the cart together. */
class CartPairTest {

    private static final long CUSTOMER = 7L;

    private final CartItemRepository repository = mock(CartItemRepository.class);
    private final ProductVariantRepository variants = mock(ProductVariantRepository.class);
    private final ProductMapper mapper = mock(ProductMapper.class);
    private final CartService service = new CartService(repository, variants, mapper);
    private final List<CartItem> cart = new ArrayList<>();
    private Product product;
    private ProductVariant white;
    private ProductVariant black;
    private long nextId = 50;

    @BeforeEach
    void setUp() {
        Category category = Category.builder().categoryId(1).categoryName("Áo").isActive(true).build();
        product = Product.builder().productId(1L).productName("Áo đôi").priceBase(new BigDecimal("250000")).isActive(true)
                .allowPair(true).pairPrice(new BigDecimal("459001")).category(category).build();
        white = variant(101, product, "Trắng");
        black = variant(102, product, "Đen");
        when(variants.findById(101L)).thenReturn(Optional.of(white));
        when(variants.findById(102L)).thenReturn(Optional.of(black));
        when(mapper.availableByVariantId(any())).thenReturn(Map.of(101L, 5, 102L, 3));
        when(repository.save(any(CartItem.class))).thenAnswer(call -> {
            CartItem line = call.getArgument(0);
            if (line.getCartItemId() == null) {
                line.setCartItemId(nextId++);
                cart.add(line);
            }
            return line;
        });
        when(repository.findByCustomerIdAndPairGroupIdIsNotNull(CUSTOMER)).thenAnswer(call -> List.copyOf(cart));
        when(repository.findByCustomerIdAndPairGroupId(any(), any())).thenAnswer(call -> List.copyOf(cart));
        when(repository.findByCustomerIdOrderByUpdatedAtDesc(CUSTOMER)).thenAnswer(call -> List.copyOf(cart));
    }

    private static ProductVariant variant(long id, Product product, String color) {
        return ProductVariant.builder().variantId(id).product(product).color(color).size("M").sku("SKU" + id).isActive(true).build();
    }

    private static AddPairToCartRequest pair(long first, long second, int quantity) {
        return AddPairToCartRequest.builder().firstVariantId(first).secondVariantId(second).quantity(quantity).build();
    }

    @Test
    void aPairSharesItsPriceWithoutLosingADong() {
        List<CartItemResponse> lines = service.addPair(CUSTOMER, pair(101, 102, 1));

        assertThat(lines).hasSize(2);
        assertThat(lines.get(0).getPairGroupId()).isNotNull().isEqualTo(lines.get(1).getPairGroupId());
        assertThat(lines.get(0).getUnitPrice()).isEqualByComparingTo("229500");
        assertThat(lines.get(1).getUnitPrice()).isEqualByComparingTo("229501");
        assertThat(service.getCart(CUSTOMER).getSubtotalAmount()).isEqualByComparingTo("459001");
    }

    @Test
    void withoutItsOwnPriceAPairCostsTwoShirts() {
        product.setPairPrice(null);
        service.addPair(CUSTOMER, pair(101, 102, 1));

        assertThat(service.getCart(CUSTOMER).getSubtotalAmount()).isEqualByComparingTo("500000");
    }

    @Test
    void aProductThatOnlySellsSinglesRefusesPairs() {
        product.setAllowPair(false);

        assertThatThrownBy(() -> service.addPair(CUSTOMER, pair(101, 102, 1)))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("chỉ bán lẻ");
    }

    @Test
    void twoProductsCannotMakeAPair() {
        Product other = Product.builder().productId(2L).productName("Hoodie").priceBase(BigDecimal.TEN).isActive(true)
                .category(product.getCategory()).build();
        when(variants.findById(201L)).thenReturn(Optional.of(variant(201, other, "Đen")));

        assertThatThrownBy(() -> service.addPair(CUSTOMER, pair(101, 201, 1)))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("cùng một sản phẩm");
    }

    @Test
    void theSameVariantTwiceNeedsTwiceTheStock() {
        service.addPair(CUSTOMER, pair(102, 102, 1));
        cart.clear();

        assertThatThrownBy(() -> service.addPair(CUSTOMER, pair(102, 102, 2)))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("chỉ còn 3 cái");
    }

    @Test
    void theSamePairAgainRaisesTheQuantityInEitherOrder() {
        service.addPair(CUSTOMER, pair(101, 102, 1));
        service.addPair(CUSTOMER, pair(102, 101, 1));

        assertThat(cart).hasSize(2).allSatisfy(line -> assertThat(line.getQuantity()).isEqualTo(2));
    }

    @Test
    void theQuantityChangesOnBothLinesWithinTheStock() {
        service.addPair(CUSTOMER, pair(101, 102, 1));
        Long id = cart.get(0).getCartItemId();
        when(repository.findByCartItemIdAndCustomerId(id, CUSTOMER)).thenReturn(Optional.of(cart.get(0)));
        UpdateCartItemRequest three = new UpdateCartItemRequest();
        three.setQuantity(3);

        service.updateItem(CUSTOMER, id, three);
        assertThat(cart).allSatisfy(line -> assertThat(line.getQuantity()).isEqualTo(3));

        UpdateCartItemRequest four = new UpdateCartItemRequest();
        four.setQuantity(4);
        assertThatThrownBy(() -> service.updateItem(CUSTOMER, id, four)).isInstanceOf(BadRequestException.class);
    }

    @Test
    void aShirtOfAPairCannotChangeItsVariantAlone() {
        service.addPair(CUSTOMER, pair(101, 102, 1));
        Long id = cart.get(0).getCartItemId();
        when(repository.findByCartItemIdAndCustomerId(id, CUSTOMER)).thenReturn(Optional.of(cart.get(0)));
        UpdateCartItemRequest change = new UpdateCartItemRequest();
        change.setQuantity(1);
        change.setVariantId(102L);

        assertThatThrownBy(() -> service.updateItem(CUSTOMER, id, change)).isInstanceOf(BadRequestException.class);
    }

    @Test
    void removingOneLineRemovesThePair() {
        service.addPair(CUSTOMER, pair(101, 102, 1));
        Long id = cart.get(0).getCartItemId();
        when(repository.findByCartItemIdAndCustomerId(id, CUSTOMER)).thenReturn(Optional.of(cart.get(0)));

        service.deleteItem(CUSTOMER, id);

        verify(repository).deleteAll(List.copyOf(cart));
    }

    @Test
    void halfAPairCannotBeOrdered() {
        service.addPair(CUSTOMER, pair(101, 102, 1));

        assertThatThrownBy(() -> service.selectItems(CUSTOMER, List.of(cart.get(0).getCartItemId())))
                .isInstanceOf(ConflictException.class).hasMessageContaining("cả hai áo");
        assertThat(service.selectItems(CUSTOMER, cart.stream().map(CartItem::getCartItemId).toList())).hasSize(2);
    }

    @Test
    void whenOneShirtStopsTheWholePairIsUnavailable() {
        service.addPair(CUSTOMER, pair(101, 102, 1));
        black.setIsActive(false);

        CartResponse response = service.getCart(CUSTOMER);

        assertThat(response.isHasUnavailableItems()).isTrue();
        assertThat(response.getItems()).allSatisfy(line -> assertThat(line.getAvailable()).isFalse());
        assertThat(response.getSubtotalAmount()).isEqualByComparingTo("0");
    }
}
