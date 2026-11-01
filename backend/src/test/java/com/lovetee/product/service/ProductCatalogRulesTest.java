package com.lovetee.product.service;

import com.lovetee.category.Category;
import com.lovetee.category.CategoryRepository;
import com.lovetee.category.CategoryTree;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.inventory.dto.StockDtos.DocumentDetail;
import com.lovetee.inventory.dto.StockDtos.DocumentRequest;
import com.lovetee.inventory.dto.StockDtos.DocumentSummary;
import com.lovetee.inventory.service.InMemoryStock;
import com.lovetee.inventory.service.StockDocumentService;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.product.dto.ProductDetailResponse;
import com.lovetee.product.dto.admin.ProductImageRequest;
import com.lovetee.product.dto.admin.ProductImageUpdateRequest;
import com.lovetee.product.dto.admin.ProductImportRequest;
import com.lovetee.product.entity.ProductImage;
import org.mockito.ArgumentCaptor;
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
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

/** Unique product names, variants without duplicates (one colour, several sizes at once), colours that can be renamed. */
class ProductCatalogRulesTest {

    private final ProductRepository products = mock(ProductRepository.class);
    private final ProductVariantRepository variants = mock(ProductVariantRepository.class);
    private final CategoryRepository categories = mock(CategoryRepository.class);
    private final ProductColorRepository colors = mock(ProductColorRepository.class);
    private final ProductAttributeService attributes = new ProductAttributeService(mock(ProductSizeRepository.class), colors, variants);
    private final StockDocumentService documents = mock(StockDocumentService.class);
    private final SecurityUtils securityUtils = mock(SecurityUtils.class);
    private final ProductImageRepository images = mock(ProductImageRepository.class);
    private final ProductMapper mapper = mock(ProductMapper.class);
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
        service = new AdminProductService(products, variants, images, categories,
                mock(CategoryTree.class), mock(AdminProductQuery.class), mapper, new InMemoryStock().service,
                securityUtils, mock(EntityManager.class), colors, documents);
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

    /** A new product arrives without id: the repository gives it one and the variants get theirs. */
    private ProductUpsertRequest newProductWithVariantsAndStock() {
        when(products.saveAndFlush(any(Product.class))).thenAnswer(call -> {
            Product saved = call.getArgument(0);
            if (saved.getProductId() == null) {
                saved.setProductId(20L);
                saved.setProductCode("SP000020");
            }
            return saved;
        });
        long[] nextId = {100};
        when(variants.saveAndFlush(any(ProductVariant.class))).thenAnswer(call -> {
            ProductVariant variant = call.getArgument(0);
            variant.setVariantId(nextId[0]++);
            return variant;
        });
        when(mapper.toDetail(any(), eq(false))).thenReturn(new ProductDetailResponse());
        ProductUpsertRequest request = request("Áo mới");
        VariantUpsertRequest small = new VariantUpsertRequest();
        small.setGender("unisex");
        small.setSize("S");
        small.setColor("Trắng");
        VariantUpsertRequest medium = new VariantUpsertRequest();
        medium.setGender("unisex");
        medium.setSize("M");
        medium.setColor("Trắng");
        request.setVariants(List.of(small, medium));
        return request;
    }

    private static ProductImportRequest.Line importLine(String size, String color, int quantity) {
        ProductImportRequest.Line line = new ProductImportRequest.Line();
        line.setSize(size);
        line.setColor(color);
        line.setQuantity(quantity);
        line.setUnitCost(new BigDecimal("120000"));
        return line;
    }

    @Test
    void aNewProductIsReceivedInTheSameRequest() {
        ProductUpsertRequest request = newProductWithVariantsAndStock();
        ProductImportRequest receipt = new ProductImportRequest();
        receipt.setDeclaredQuantity(10);
        receipt.setSupplierName("Xưởng may");
        receipt.setLines(List.of(importLine("m", "trắng", 6)));
        request.setInitialImport(receipt);
        when(documents.create(any(), any())).thenReturn(new DocumentDetail(new DocumentSummary(41, "PN000041", "import",
                "Phiếu nhập hàng", null, null, 1, 6, 10, 1, null, null), List.of()));

        assertThat(service.createProduct(request).getImportDocumentCode()).isEqualTo("PN000041");

        ArgumentCaptor<DocumentRequest> sent = ArgumentCaptor.forClass(DocumentRequest.class);
        verify(documents).create(any(), sent.capture());
        assertThat(sent.getValue().getDeclaredQuantity()).isEqualTo(10);
        assertThat(sent.getValue().getLines()).singleElement().satisfies(line -> {
            assertThat(line.getVariantId()).isEqualTo(101);
            assertThat(line.getQuantity()).isEqualTo(6);
        });
    }

    @Test
    void aReceiptLineWithoutItsVariantFailsTheWholeCreation() {
        ProductUpsertRequest request = newProductWithVariantsAndStock();
        ProductImportRequest receipt = new ProductImportRequest();
        receipt.setDeclaredQuantity(10);
        receipt.setLines(List.of(importLine("XL", "Trắng", 6)));
        request.setInitialImport(receipt);

        assertThatThrownBy(() -> service.createProduct(request)).isInstanceOf(BadRequestException.class)
                .hasMessageContaining("XL / Trắng");
        verify(documents, never()).create(any(), any());
    }

    @Test
    void aColourImageNeedsAVariantOfThatColourAndIsNeverTheThumbnail() {
        ProductColor white = ProductColor.builder().colorId(9).colorName("White").hexCode("#FFFFFF").displayOrder(9).build();
        ProductColor black = ProductColor.builder().colorId(7).colorName("Black").hexCode("#111111").displayOrder(7).build();
        when(colors.findById(9)).thenReturn(Optional.of(white));
        when(colors.findById(7)).thenReturn(Optional.of(black));
        when(colors.findFirstByColorNameIgnoreCase("White")).thenReturn(Optional.of(white));
        when(colors.findFirstByColorNameIgnoreCase("Black")).thenReturn(Optional.of(black));
        when(images.save(any(ProductImage.class))).thenAnswer(call -> call.getArgument(0));

        ProductImageRequest image = new ProductImageRequest();
        image.setImageUrl("/uploads/a.jpg");
        image.setColorId(7);
        assertThatThrownBy(() -> service.addImage(5L, image)).isInstanceOf(BadRequestException.class)
                .hasMessage("Sản phẩm chưa có biến thể màu Black");

        image.setColorId(9);
        service.addImage(5L, image);
        ProductImage added = product.getImages().get(0);
        assertThat(added.getColor()).isSameAs(white);
        assertThat(added.getIsThumbnail()).isFalse();

        added.setImageId(1L);
        when(images.findById(1L)).thenReturn(Optional.of(added));
        ProductImageUpdateRequest thumbnail = new ProductImageUpdateRequest();
        thumbnail.setIsThumbnail(true);
        assertThatThrownBy(() -> service.updateImage(1L, thumbnail)).isInstanceOf(BadRequestException.class);
    }

    @Test
    void pairSellingNeedsAVariantOnSale() {
        ProductUpsertRequest on = request("Áo thun Forever");
        on.setAllowPair(true);
        on.setPairPrice(new BigDecimal("459000"));

        service.updateProduct(5L, on);
        assertThat(product.getAllowPair()).isTrue();
        assertThat(product.getEffectivePairPrice()).isEqualByComparingTo("459000");

        product.getVariants().get(0).setIsActive(false);
        assertThatThrownBy(() -> service.updateProduct(5L, on)).isInstanceOf(ConflictException.class)
                .hasMessageContaining("mua theo cặp");
    }

    @Test
    void withoutPairFieldsAnUpdateLeavesThePairSettings() {
        product.setAllowPair(true);
        product.setPairPrice(new BigDecimal("459000"));

        service.updateProduct(5L, request("Áo thun Forever"));

        assertThat(product.getAllowPair()).isTrue();
        assertThat(product.getPairPrice()).isEqualByComparingTo("459000");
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
