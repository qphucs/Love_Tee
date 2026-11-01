package com.lovetee.product.service;

import com.lovetee.category.Category;
import com.lovetee.category.CategoryRepository;
import com.lovetee.category.CategoryTree;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.inventory.service.InMemoryStock;
import com.lovetee.product.dto.admin.ProductAttributeDtos.ColorUpdateRequest;
import com.lovetee.product.dto.admin.ProductUpsertRequest;
import com.lovetee.product.dto.admin.VariantBatchRequest;
import com.lovetee.product.dto.admin.VariantUpsertRequest;
import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductColor;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.product.repository.AdminProductQuery;
import com.lovetee.product.repository.ProductColorRepository;
import com.lovetee.product.repository.ProductImageRepository;
import com.lovetee.product.repository.ProductRepository;
import com.lovetee.product.repository.ProductSizeRepository;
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

/** Unique product names, variants without duplicates (one colour, several sizes at once), colours that can be renamed. */
class ProductCatalogRulesTest {

    private final ProductRepository products = mock(ProductRepository.class);
    private final ProductVariantRepository variants = mock(ProductVariantRepository.class);
    private final CategoryRepository categories = mock(CategoryRepository.class);
    private final ProductColorRepository colors = mock(ProductColorRepository.class);
    private final ProductAttributeService attributes = new ProductAttributeService(mock(ProductSizeRepository.class), colors, variants);
    private Product product;
    private AdminProductService service;

    @BeforeEach
    void setUp() {
        Category category = Category.builder().categoryId(3).categoryName("Áo thun đôi").isActive(true).build();
        product = Product.builder().productId(5L).productCode("SP000005").productName("Áo thun Forever")
                .category(category).categoryId(3L).priceBase(new BigDecimal("250000")).isActive(true).build();
        product.getVariants().add(ProductVariant.builder().variantId(10L).product(product).sku("SP000005-WHITE-M")
                .gender("unisex").size("M").color("White").isActive(true).build());
        when(products.findById(5L)).thenReturn(Optional.of(product));
        when(products.findOtherWithName(any(), any())).thenReturn(Optional.empty());
        when(products.save(any(Product.class))).thenAnswer(call -> call.getArgument(0));
        when(categories.findById(3)).thenReturn(Optional.of(category));
        when(variants.findById(10L)).thenReturn(Optional.of(product.getVariants().get(0)));
        when(variants.save(any(ProductVariant.class))).thenAnswer(call -> call.getArgument(0));
        when(variants.saveAndFlush(any(ProductVariant.class))).thenAnswer(call -> call.getArgument(0));
        when(colors.saveAndFlush(any(ProductColor.class))).thenAnswer(call -> call.getArgument(0));
        service = new AdminProductService(products, variants, mock(ProductImageRepository.class), categories,
                mock(CategoryTree.class), mock(AdminProductQuery.class), mock(ProductMapper.class), new InMemoryStock().service,
                mock(SecurityUtils.class), mock(EntityManager.class));
    }

    @Test
    void aNameIsStoredWithoutExtraSpaces() {
        assertThat(ProductNames.clean("  Áo   thun\u00A0 đôi ")).isEqualTo("Áo thun đôi");
        assertThat(ProductNames.clean("A\u0301o")).isEqualTo("Áo");
    }

    @Test
    void aNameOfAnotherProductIsRefusedWithItsId() {
        Product other = Product.builder().productId(9L).productCode("SP000009").productName("Polo Couple").build();
        when(products.findOtherWithName("polo couple", null)).thenReturn(Optional.of(other));

        assertThatThrownBy(() -> service.createProduct(request("polo   couple")))
                .isInstanceOf(ConflictException.class)
                .hasMessage("Tên sản phẩm đã tồn tại: SP000009 · Polo Couple");
        verify(products, never()).saveAndFlush(any());
    }

    @Test
    void aProductKeepsItsOwnNameAndItsCodeCannotChange() {
        service.updateProduct(5L, request("  Áo thun  Forever "));

        verify(products).findOtherWithName("Áo thun Forever", 5L);
        assertThat(product.getProductName()).isEqualTo("Áo thun Forever");
        assertThat(product.getProductCode()).isEqualTo("SP000005");
    }

    @Test
    void theFormAsksIfANameIsFree() {
        Product other = Product.builder().productId(9L).productCode("SP000009").productName("Polo Couple").build();
        when(products.findOtherWithName("Polo Couple", 5L)).thenReturn(Optional.of(other));

        assertThat(service.checkName("Polo Couple", 5L).available()).isFalse();
        assertThat(service.checkName("Polo Couple", 5L).message()).isEqualTo("Tên sản phẩm đã tồn tại: SP000009 · Polo Couple");
        assertThat(service.checkName("Tên mới", 5L).available()).isTrue();
    }

    @Test
    void severalSizesOfAColourAreCreatedAtOnceWithStockZero() {
        assertThat(service.addVariants(5L, batch("White", "L", "XL"))).hasSize(2);

        assertThat(product.getVariants()).extracting(ProductVariant::getSku)
                .containsExactly("SP000005-WHITE-M", "SP000005-WHITE-L", "SP000005-WHITE-XL");
        assertThat(product.getVariants().get(2).getGender()).isEqualTo("unisex");
        assertThat(product.getVariants().get(2).getWeightG()).isEqualTo(300);
    }

    @Test
    void aSizeAndColourTheProductHasIsRefusedWhateverTheGender() {
        assertThatThrownBy(() -> service.addVariants(5L, batch("white", "L", "m")))
                .isInstanceOf(ConflictException.class)
                .hasMessage("Sản phẩm đã có biến thể m / white");

        VariantUpsertRequest male = new VariantUpsertRequest();
        male.setGender("male");
        male.setSize("M");
        male.setColor("White");
        assertThatThrownBy(() -> service.addVariant(5L, male)).isInstanceOf(ConflictException.class);
    }

    @Test
    void anUpdateLeavesTheSkuAndAnOldWeight() {
        ProductVariant variant = product.getVariants().get(0);
        variant.setWeightG(450);
        VariantUpsertRequest update = new VariantUpsertRequest();
        update.setGender("unisex");
        update.setSize("M");
        update.setColor("White");
        update.setPriceOverride(new BigDecimal("199000"));

        service.updateVariant(10L, update);

        assertThat(variant.getSku()).isEqualTo("SP000005-WHITE-M");
        assertThat(variant.getWeightG()).isEqualTo(450);
        assertThat(variant.getPriceOverride()).isEqualByComparingTo("199000");
    }

    @Test
    void aRenamedColourChangesTheVariantsTextOnly() {
        ProductColor color = ProductColor.builder().colorId(9).colorName("white").hexCode("#FFFFFF").displayOrder(9).build();
        when(colors.findById(9)).thenReturn(Optional.of(color));

        assertThat(attributes.updateColor(9, new ColorUpdateRequest(" Trắng kem ", "#fff8ec", 9)).name()).isEqualTo("Trắng kem");

        verify(variants).renameColor("white", "Trắng kem");
        assertThat(color.getHexCode()).isEqualTo("#FFF8EC");
    }

    @Test
    void aColourCannotTakeTheNameOfAnother() {
        ProductColor color = ProductColor.builder().colorId(9).colorName("white").hexCode("#FFFFFF").displayOrder(9).build();
        when(colors.findById(9)).thenReturn(Optional.of(color));
        when(colors.existsByColorNameIgnoreCase("Trắng")).thenReturn(true);

        assertThatThrownBy(() -> attributes.updateColor(9, new ColorUpdateRequest("Trắng", "#FFFFFF", 9)))
                .isInstanceOf(ConflictException.class);

        verify(variants, never()).renameColor(any(), any());
        assertThat(color.getColorName()).isEqualTo("white");
    }

    @Test
    void onlyTheCaseOfAColourNameCanChangeToo() {
        ProductColor color = ProductColor.builder().colorId(9).colorName("white").hexCode("#FFFFFF").displayOrder(9).build();
        when(colors.findById(9)).thenReturn(Optional.of(color));
        when(colors.existsByColorNameIgnoreCase("White")).thenReturn(true);

        assertThat(attributes.updateColor(9, new ColorUpdateRequest("White", "#FFFFFF", 9)).name()).isEqualTo("White");

        verify(variants).renameColor("white", "White");
    }

    private static ProductUpsertRequest request(String name) {
        ProductUpsertRequest request = new ProductUpsertRequest();
        request.setCategoryId(3);
        request.setProductName(name);
        request.setPriceBase(new BigDecimal("250000"));
        return request;
    }

    private static VariantBatchRequest batch(String color, String... sizes) {
        VariantBatchRequest request = new VariantBatchRequest();
        request.setColor(color);
        request.setSizes(List.of(sizes));
        return request;
    }
}
