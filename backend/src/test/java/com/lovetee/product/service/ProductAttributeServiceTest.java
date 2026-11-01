package com.lovetee.product.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.product.dto.admin.ProductAttributeDtos.ColorCreateRequest;
import com.lovetee.product.dto.admin.ProductAttributeDtos.ColorResponse;
import com.lovetee.product.dto.admin.ProductAttributeDtos.ColorSwatchResponse;
import com.lovetee.product.dto.admin.ProductAttributeDtos.ColorUpdateRequest;
import com.lovetee.product.dto.admin.ProductAttributeDtos.SizeCreateRequest;
import com.lovetee.product.dto.admin.ProductAttributeDtos.SizeResponse;
import com.lovetee.product.dto.admin.ProductAttributeDtos.SizeUpdateRequest;
import com.lovetee.product.entity.ProductColor;
import com.lovetee.product.entity.ProductSize;
import com.lovetee.product.repository.ProductColorRepository;
import com.lovetee.product.repository.ProductSizeRepository;
import com.lovetee.product.repository.ProductVariantRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** The size and colour lists: unique names, a valid colour code, nothing deleted, usage counted without case. */
class ProductAttributeServiceTest {

    private final ProductSizeRepository sizes = mock(ProductSizeRepository.class);
    private final ProductColorRepository colors = mock(ProductColorRepository.class);
    private final ProductVariantRepository variants = mock(ProductVariantRepository.class);
    private final ProductAttributeService service = new ProductAttributeService(sizes, colors, variants);

    @BeforeEach
    void setUp() {
        when(sizes.saveAndFlush(any(ProductSize.class))).thenAnswer(call -> call.getArgument(0));
        when(colors.saveAndFlush(any(ProductColor.class))).thenAnswer(call -> call.getArgument(0));
        when(sizes.maxDisplayOrder()).thenReturn(6);
        when(colors.maxDisplayOrder()).thenReturn(6);
        when(variants.countActiveBySize()).thenReturn(List.of());
        when(variants.countActiveByColor()).thenReturn(List.of());
    }

    @Test
    void aNewSizeGoesAfterTheLastOneAndStartsActive() {
        SizeResponse size = service.createSize(new SizeCreateRequest("  3XL ", null));

        assertThat(size.name()).isEqualTo("3XL");
        assertThat(size.displayOrder()).isEqualTo(7);
        assertThat(size.isActive()).isTrue();
        assertThat(size.variantCount()).isZero();
    }

    @Test
    void aSizeNameThatExistsIsRefusedWhateverTheCase() {
        when(sizes.existsBySizeNameIgnoreCase("xl")).thenReturn(true);

        assertThatThrownBy(() -> service.createSize(new SizeCreateRequest("xl", null)))
                .isInstanceOf(ConflictException.class).hasMessageContaining("đã có");
        verify(sizes, never()).saveAndFlush(any());
    }

    @Test
    void aSizeNameMustBeShortAsciiText() {
        for (String bad : new String[]{"Rất lớn", "A_B", "-M", "12345678901"}) {
            assertThatThrownBy(() -> service.createSize(new SizeCreateRequest(bad, null)))
                    .as(bad).isInstanceOf(BadRequestException.class);
        }
        assertThat(service.createSize(new SizeCreateRequest("42", null)).name()).isEqualTo("42");
        assertThat(service.createSize(new SizeCreateRequest("2XL/3XL", null)).name()).isEqualTo("2XL/3XL");
    }

    @Test
    void aColourNeedsAValidCodeAndIsStoredInUpperCase() {
        assertThatThrownBy(() -> service.createColor(new ColorCreateRequest("Xanh rêu", "green", null)))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("#RRGGBB");
        assertThatThrownBy(() -> service.createColor(new ColorCreateRequest("Xanh rêu", "#12345", null)))
                .isInstanceOf(BadRequestException.class);

        ColorResponse color = service.createColor(new ColorCreateRequest(" Xanh rêu ", "#4a5d23", null));
        assertThat(color.name()).isEqualTo("Xanh rêu");
        assertThat(color.hexCode()).isEqualTo("#4A5D23");
        assertThat(color.displayOrder()).isEqualTo(7);
    }

    @Test
    void aColourNameThatExistsIsRefusedWhateverTheCase() {
        when(colors.existsByColorNameIgnoreCase("đen")).thenReturn(true);

        assertThatThrownBy(() -> service.createColor(new ColorCreateRequest("đen", "#000000", null)))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    void theNameNeverChangesButTheCodeAndThePositionCan() {
        ProductColor red = ProductColor.builder().colorId(4).colorName("Đỏ").hexCode("#E11D48").displayOrder(4).isActive(true).build();
        when(colors.findById(4)).thenReturn(Optional.of(red));

        ColorResponse updated = service.updateColor(4, new ColorUpdateRequest(null, "#b91c1c", 2));

        assertThat(updated.name()).isEqualTo("Đỏ");
        assertThat(updated.hexCode()).isEqualTo("#B91C1C");
        assertThat(updated.displayOrder()).isEqualTo(2);

        ProductSize xl = ProductSize.builder().sizeId(4).sizeName("XL").displayOrder(4).isActive(true).build();
        when(sizes.findById(4)).thenReturn(Optional.of(xl));
        assertThat(service.updateSize(4, new SizeUpdateRequest(9)).name()).isEqualTo("XL");
        assertThat(xl.getDisplayOrder()).isEqualTo(9);
    }

    @Test
    void turningOffHidesAnEntryAndDeletesNothing() {
        ProductSize xl = ProductSize.builder().sizeId(4).sizeName("XL").displayOrder(4).isActive(true).build();
        when(sizes.findById(4)).thenReturn(Optional.of(xl));

        assertThat(service.updateSizeStatus(4, false).isActive()).isFalse();
        assertThat(service.updateSizeStatus(4, true).isActive()).isTrue();
        verify(sizes, never()).delete(any(ProductSize.class));
        verify(sizes, never()).deleteById(any());
    }

    @Test
    void anUnknownEntryIsNotFound() {
        when(sizes.findById(99)).thenReturn(Optional.empty());
        when(colors.findById(99)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.updateSizeStatus(99, false)).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.updateColorStatus(99, false)).isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void usageIsCountedWithoutCaseAndShownInTheLists() {
        when(sizes.findAllByOrderByDisplayOrderAscSizeNameAsc()).thenReturn(List.of(
                ProductSize.builder().sizeId(1).sizeName("M").displayOrder(1).isActive(true).build(),
                ProductSize.builder().sizeId(2).sizeName("Free").displayOrder(2).isActive(true).build()));
        when(variants.countActiveBySize()).thenReturn(List.<Object[]>of(new Object[]{"m", 3L}, new Object[]{"s", 1L}));
        when(colors.findAllByOrderByDisplayOrderAscColorNameAsc()).thenReturn(List.of(
                ProductColor.builder().colorId(1).colorName("Trắng").hexCode("#FFFFFF").displayOrder(1).isActive(true).build()));
        when(variants.countActiveByColor()).thenReturn(List.<Object[]>of(new Object[]{"trắng", 5L}));

        assertThat(service.sizes()).extracting(SizeResponse::name, SizeResponse::variantCount)
                .containsExactly(tuple("M", 3L), tuple("Free", 0L));
        assertThat(service.colors()).extracting(ColorResponse::variantCount).containsExactly(5L);
    }

    @Test
    void theShopGetsEveryColourCodeEvenOfHiddenColours() {
        when(colors.findAllByOrderByDisplayOrderAscColorNameAsc()).thenReturn(List.of(
                ProductColor.builder().colorId(1).colorName("Trắng").hexCode("#FFFFFF").displayOrder(1).isActive(true).build(),
                ProductColor.builder().colorId(2).colorName("Cam").hexCode("#F97316").displayOrder(2).isActive(false).build()));

        assertThat(service.swatches()).extracting(ColorSwatchResponse::name, ColorSwatchResponse::hexCode)
                .containsExactly(tuple("Trắng", "#FFFFFF"), tuple("Cam", "#F97316"));
    }
}
