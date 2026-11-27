package com.lovetee.product.service;

import com.lovetee.category.Category;
import com.lovetee.category.CategoryRepository;
import com.lovetee.category.CategoryTree;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.inventory.entity.StockMovement;
import com.lovetee.inventory.service.InMemoryStock;
import com.lovetee.product.dto.admin.AdminProductDtos.DiscontinueCheck;
import com.lovetee.product.dto.admin.AdminProductDtos.StatusChangeResult;
import com.lovetee.product.dto.admin.VariantUpsertRequest;
import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.product.repository.AdminProductQuery;
import com.lovetee.product.repository.ProductImageRepository;
import com.lovetee.product.repository.ProductRepository;
import com.lovetee.product.repository.ProductVariantRepository;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** "Xoá" = ngừng kinh doanh: blocked by pending orders, otherwise everything off and the whole stock to 0. */
class ProductDiscontinueTest {

    private final InMemoryStock stock = new InMemoryStock()
            .stock(10, 7).stock(11, 0);
    private final ProductRepository productRepository = mock(ProductRepository.class);
    private final ProductVariantRepository variantRepository = mock(ProductVariantRepository.class);
    private final AdminProductQuery productQuery = mock(AdminProductQuery.class);
    private final SecurityUtils securityUtils = mock(SecurityUtils.class);
    private Category category;
    private Product product;
    private AdminProductService service;

    @BeforeEach
    void setUp() {
        category = Category.builder().categoryId(3).categoryName("Áo thun đôi").isActive(true).build();
        product = Product.builder().productId(5L).productCode("SP000005").productName("Áo thun Forever")
                .category(category).categoryId(3L).priceBase(new BigDecimal("250000")).isActive(true).build();
        product.getVariants().add(variant(10, "M"));
        product.getVariants().add(variant(11, "L"));
        when(productRepository.findById(5L)).thenReturn(Optional.of(product));
        when(variantRepository.findById(10L)).thenReturn(Optional.of(product.getVariants().get(0)));
        when(productQuery.pendingInvoiceCodes(any())).thenReturn(List.of());
        when(securityUtils.getCurrentAccountId()).thenReturn(7);
        service = new AdminProductService(productRepository, variantRepository, mock(ProductImageRepository.class),
                mock(CategoryRepository.class), mock(CategoryTree.class), productQuery, mock(ProductMapper.class),
                stock.service, securityUtils, mock(EntityManager.class),
                mock(com.lovetee.product.repository.ProductColorRepository.class),
                mock(com.lovetee.inventory.service.StockDocumentService.class), new ProductPricing(java.time.Clock.systemDefaultZone()));
    }

    @Test
    void theDialogTellsHowMuchStockGoesToZero() {
        DiscontinueCheck check = service.checkProductDiscontinue(5L);

        assertThat(check.skuWithStock()).isEqualTo(1);
        assertThat(check.units()).isEqualTo(7);
        assertThat(check.blocked()).isFalse();
    }

    @Test
    void pendingOnlineOrdersBlockItAndNothingChanges() {
        when(productQuery.pendingInvoiceCodes(any())).thenReturn(List.of("INV202610090003", "INV202610090007"));

        assertThatThrownBy(() -> service.setProductStatus(5L, false))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("INV202610090003, INV202610090007");
        assertThat(product.getIsActive()).isTrue();
        assertThat(stock.quantity(10)).isEqualTo(7);
        assertThat(stock.movements).isEmpty();
    }

    @Test
    void discontinuingTurnsEverythingOffAndWritesTheStockOff() {
        StatusChangeResult result = service.setProductStatus(5L, false);

        assertThat(product.getIsActive()).isFalse();
        assertThat(product.getVariants()).allSatisfy(variant -> assertThat(variant.getIsActive()).isFalse());
        assertThat(result.skuWrittenOff()).isEqualTo(1);
        assertThat(result.unitsWrittenOff()).isEqualTo(7);
        assertThat(stock.quantity(10)).isZero();
        assertThat(stock.movements).extracting(StockMovement::getChangeQty).containsExactly(-7);
        assertThat(stock.movements).allSatisfy(movement -> {
            assertThat(movement.getType()).isEqualTo("discontinue");
            assertThat(movement.getReason()).isEqualTo("Ngừng kinh doanh sản phẩm SP000005");
            assertThat(movement.getCreatedByAccountId()).isEqualTo(7);
        });
    }

    @Test
    void reactivatingKeepsTheStockAtZero() {
        service.setProductStatus(5L, false);
        StatusChangeResult result = service.setProductStatus(5L, true);

        assertThat(result.active()).isTrue();
        assertThat(product.getIsActive()).isTrue();
        assertThat(product.getVariants()).allSatisfy(variant -> assertThat(variant.getIsActive()).isTrue());
        assertThat(stock.quantity(10)).isZero();
    }

    @Test
    void aProductOfACategoryThatIsOffCannotBeReactivated() {
        service.setProductStatus(5L, false);
        category.setIsActive(false);

        assertThatThrownBy(() -> service.setProductStatus(5L, true))
                .isInstanceOf(ConflictException.class).hasMessageContaining("Áo thun đôi");
    }

    @Test
    void aVariantIsDiscontinuedAloneForItsSku() {
        StatusChangeResult result = service.setVariantStatus(10L, false);

        assertThat(result.unitsWrittenOff()).isEqualTo(7);
        assertThat(product.getVariants().get(0).getIsActive()).isFalse();
        assertThat(product.getVariants().get(1).getIsActive()).isTrue();
        assertThat(product.getIsActive()).isTrue();
        assertThat(stock.movements).allSatisfy(movement ->
                assertThat(movement.getReason()).isEqualTo("Ngừng kinh doanh biến thể SP000005-TRANG-M"));
    }

    @Test
    void theOptionsOfAVariantAreFixed() {
        VariantUpsertRequest request = new VariantUpsertRequest();
        request.setGender("unisex");
        request.setSize("L");
        request.setColor("Trắng");

        assertThatThrownBy(() -> service.updateVariant(10L, request)).isInstanceOf(BadRequestException.class);
    }

    private ProductVariant variant(long id, String size) {
        return ProductVariant.builder().variantId(id).product(product).sku("SP000005-TRANG-" + size).gender("unisex")
                .size(size).color("Trắng").isActive(true).build();
    }
}
