package com.lovetee.cart.service;

import com.lovetee.cart.dto.AddPairToCartRequest;
import com.lovetee.cart.dto.AddToCartRequest;
import com.lovetee.cart.dto.CartItemResponse;
import com.lovetee.cart.dto.CartResponse;
import com.lovetee.cart.dto.UpdateCartItemRequest;
import com.lovetee.cart.entity.CartItem;
import com.lovetee.cart.repository.CartItemRepository;
import com.lovetee.category.Category;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.product.repository.ProductVariantRepository;
import com.lovetee.product.service.ProductMapper;
import com.lovetee.product.service.ProductPricing;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Clock;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** "Áo cặp": two lines sharing a pairGroupId, priced together, changed and removed together. */
class CartPairTest {

    private static final long CUSTOMER = 7L;

    private final CartItemRepository repository = mock(CartItemRepository.class);
    private final ProductVariantRepository variants = mock(ProductVariantRepository.class);
    private final ProductMapper mapper = mock(ProductMapper.class);
    private final CartService service = new CartService(repository, variants, mapper,
            new CartLinePricing(new ProductPricing(Clock.systemDefaultZone(), productId -> java.util.Optional.of(
                    new com.lovetee.product.service.PromotionLookup.RunningPromotion(1, "KM000001", "Sale", 10,
                            java.time.LocalDateTime.now().plusDays(1))))));
    private final List<CartItem> cart = new ArrayList<>();
    private final AtomicLong ids = new AtomicLong(10);
    private Product product;
    private ProductVariant black;
    private ProductVariant white;

    @BeforeEach
    void setUp() {
        Category category = Category.builder().categoryId(1).categoryName("Áo").isActive(true).build();
        product = Product.builder().productId(1L).productName("Áo đôi").priceBase(new BigDecimal("250000"))
                .allowPair(true).pairPrice(new BigDecimal("450000"))
                .isActive(true).category(category).build();
        black = ProductVariant.builder().variantId(100L).product(product).size("M").color("Đen").sku("A").isActive(true).build();
        white = ProductVariant.builder().variantId(101L).product(product).size("S").color("Trắng").sku("B").isActive(true).build();
        when(variants.findById(100L)).thenReturn(Optional.of(black));
        when(variants.findById(101L)).thenReturn(Optional.of(white));
        when(mapper.availableByVariantId(any())).thenReturn(Map.of(100L, 5, 101L, 3));
        when(repository.save(any(CartItem.class))).thenAnswer(call -> {
            CartItem line = call.getArgument(0);
            if (line.getCartItemId() == null) {
                line.setCartItemId(ids.incrementAndGet());
                cart.add(line);
            }
            return line;
        });
        when(repository.saveAll(anyList())).thenAnswer(call -> call.getArgument(0));
        when(repository.findByCustomerIdOrderByUpdatedAtDesc(CUSTOMER)).thenAnswer(call -> List.copyOf(cart));
        when(repository.findByCustomerIdAndPairGroupIdIsNotNull(CUSTOMER))
                .thenAnswer(call -> cart.stream().filter(line -> line.getPairGroupId() != null).toList());
        when(repository.findByCustomerIdAndPairGroupId(eq(CUSTOMER), anyString()))
                .thenAnswer(call -> cart.stream().filter(line -> call.getArgument(1).equals(line.getPairGroupId())).toList());
        when(repository.findByCartItemIdAndCustomerId(anyLong(), eq(CUSTOMER)))
                .thenAnswer(call -> cart.stream().filter(line -> line.getCartItemId().equals(call.getArgument(0))).findFirst());
        when(repository.findByCustomerIdAndVariant_VariantIdAndPairGroupIdIsNull(eq(CUSTOMER), anyLong()))
                .thenAnswer(call -> cart.stream().filter(line -> line.getPairGroupId() == null
                        && line.getVariant().getVariantId().equals(call.getArgument(1))).findFirst());
    }

    private List<CartItemResponse> addPair(int pairs) {
        return service.addPair(CUSTOMER, AddPairToCartRequest.builder().firstVariantId(100L).secondVariantId(101L).quantity(pairs).build());
    }

    @Test
    void aPairIsTwoLinesAtThePairPrice() {
        List<CartItemResponse> lines = addPair(2);
        assertThat(lines).hasSize(2);
        assertThat(lines.get(0).getPairGroupId()).isNotNull().isEqualTo(lines.get(1).getPairGroupId());
        assertThat(lines).allSatisfy(line -> assertThat(line.getQuantity()).isEqualTo(2));
        BigDecimal pairTotal = lines.get(0).getLineTotal().add(lines.get(1).getLineTotal());
        assertThat(pairTotal).isEqualByComparingTo("900000"); // 2 pairs x 450.000
        assertThat(lines.get(0).getPairPrice()).isEqualByComparingTo("450000");
        assertThat(lines.get(0).getPairOriginalPrice()).isEqualByComparingTo("500000");
    }

    @Test
    void twoSingleShirtsStayAtTheSinglePrice() {
        service.addItem(CUSTOMER, AddToCartRequest.builder().variantId(100L).quantity(2).build());
        CartResponse response = service.getCart(CUSTOMER);
        assertThat(response.getSubtotalAmount()).isEqualByComparingTo("450000"); // 2 x campaign -10% 225.000
        assertThat(response.getItems().get(0).getOriginalUnitPrice()).isEqualByComparingTo("250000");
    }

    @Test
    void theSamePairAgainAddsPairsAndSinglesStayApart() {
        addPair(1);
        addPair(1);
        service.addItem(CUSTOMER, AddToCartRequest.builder().variantId(100L).quantity(1).build());
        assertThat(cart).hasSize(3);
        assertThat(cart.stream().filter(line -> line.getPairGroupId() != null)).allSatisfy(line -> assertThat(line.getQuantity()).isEqualTo(2));
        assertThat(service.getCart(CUSTOMER).getSubtotalAmount()).isEqualByComparingTo("1125000"); // 2 pairs + 1 single
    }

    @Test
    void changingTheNumberOfPairsChangesBothLines() {
        Long lineId = addPair(1).get(1).getCartItemId();
        service.updateItem(CUSTOMER, lineId, new UpdateCartItemRequest(3, null));
        assertThat(cart).allSatisfy(line -> assertThat(line.getQuantity()).isEqualTo(3));
        assertThatThrownBy(() -> service.updateItem(CUSTOMER, lineId, new UpdateCartItemRequest(4, null)))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("3 cặp");
    }

    @Test
    void halfAPairCannotBeTickedForTheCheckout() {
        Long lineId = addPair(1).get(0).getCartItemId();
        assertThatThrownBy(() -> service.selectItems(CUSTOMER, List.of(lineId)))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("cả hai áo");
    }

    @Test
    void aProductNotSoldAsAPairRefusesPairs() {
        product.setAllowPair(false);
        assertThatThrownBy(() -> addPair(1)).isInstanceOf(BadRequestException.class).hasMessageContaining("chưa mở bán theo cặp");
    }

    @Test
    void theSameVariantTwiceNeedsTwoPerPair() {
        when(mapper.availableByVariantId(any())).thenReturn(Map.of(100L, 3));
        assertThatThrownBy(() -> service.addPair(CUSTOMER,
                AddPairToCartRequest.builder().firstVariantId(100L).secondVariantId(100L).quantity(2).build()))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("1 cặp");
    }
}
