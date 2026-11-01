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
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * The sizes and colours the admin can choose for a product ("Size & màu sắc"). Never deleted: turning one off hides it
 * from the product form while the variants that already use it keep it. The name of a size never changes (it is in the
 * SKU of the variants and means what it says). The name of a colour can: the variants store the colour as text and show
 * the new name in the same transaction, their SKU stays. Invoices keep the name of the day (snapshot).
 */
@Service
@RequiredArgsConstructor
@Transactional
public class ProductAttributeService {

    /** size is VARCHAR(10): ASCII only. */
    private static final Pattern SIZE_NAME = Pattern.compile("^[A-Za-z0-9][A-Za-z0-9 ./+-]{0,9}$");
    private static final Pattern COLOR_NAME = Pattern.compile("^[\\p{L}\\p{N}][\\p{L}\\p{N} '-]{0,49}$");
    private static final Pattern HEX = Pattern.compile("^#[0-9A-Fa-f]{6}$");

    private final ProductSizeRepository sizeRepository;
    private final ProductColorRepository colorRepository;
    private final ProductVariantRepository variantRepository;

    // ---------------------------------------------------------------- sizes

    @Transactional(readOnly = true)
    public List<SizeResponse> sizes() {
        Map<String, Long> used = usage(variantRepository.countActiveBySize());
        return sizeRepository.findAllByOrderByDisplayOrderAscSizeNameAsc().stream()
                .map(size -> toResponse(size, used.getOrDefault(key(size.getSizeName()), 0L)))
                .toList();
    }

    public SizeResponse createSize(SizeCreateRequest request) {
        String name = request.name().trim();
        if (!SIZE_NAME.matcher(name).matches()) {
            throw new BadRequestException("Size chỉ gồm chữ, số, khoảng trắng và . / + - (tối đa 10 ký tự)");
        }
        if (sizeRepository.existsBySizeNameIgnoreCase(name)) {
            throw new ConflictException("Size \"" + name + "\" đã có trong danh sách");
        }
        ProductSize size = ProductSize.builder()
                .sizeName(name)
                .displayOrder(request.displayOrder() != null ? request.displayOrder() : sizeRepository.maxDisplayOrder() + 1)
                .isActive(true)
                .build();
        return toResponse(sizeRepository.saveAndFlush(size), 0);
    }

    public SizeResponse updateSize(Integer sizeId, SizeUpdateRequest request) {
        ProductSize size = findSize(sizeId);
        if (request.displayOrder() != null) {
            size.setDisplayOrder(request.displayOrder());
        }
        return toResponse(sizeRepository.saveAndFlush(size), sizeUsage(size));
    }

    /** Hides a size from the product form (or shows it again); variants that use it are not touched. */
    public SizeResponse updateSizeStatus(Integer sizeId, boolean isActive) {
        ProductSize size = findSize(sizeId);
        size.setIsActive(isActive);
        return toResponse(sizeRepository.saveAndFlush(size), sizeUsage(size));
    }

    // ---------------------------------------------------------------- colours

    @Transactional(readOnly = true)
    public List<ColorResponse> colors() {
        Map<String, Long> used = usage(variantRepository.countActiveByColor());
        return colorRepository.findAllByOrderByDisplayOrderAscColorNameAsc().stream()
                .map(color -> toResponse(color, used.getOrDefault(key(color.getColorName()), 0L)))
                .toList();
    }

    public ColorResponse createColor(ColorCreateRequest request) {
        String name = request.name().trim();
        refuseBadColorName(name);
        if (colorRepository.existsByColorNameIgnoreCase(name)) {
            throw new ConflictException("Màu \"" + name + "\" đã có trong danh sách");
        }
        ProductColor color = ProductColor.builder()
                .colorName(name)
                .hexCode(normalizedHex(request.hexCode()))
                .displayOrder(request.displayOrder() != null ? request.displayOrder() : colorRepository.maxDisplayOrder() + 1)
                .isActive(true)
                .build();
        return toResponse(colorRepository.saveAndFlush(color), 0);
    }

    public ColorResponse updateColor(Integer colorId, ColorUpdateRequest request) {
        ProductColor color = findColor(colorId);
        String hexCode = normalizedHex(request.hexCode());
        if (request.name() != null && !request.name().isBlank()) {
            rename(color, request.name().trim());
        }
        color.setHexCode(hexCode);
        if (request.displayOrder() != null) {
            color.setDisplayOrder(request.displayOrder());
        }
        return toResponse(colorRepository.saveAndFlush(color), colorUsage(color));
    }

    public ColorResponse updateColorStatus(Integer colorId, boolean isActive) {
        ProductColor color = findColor(colorId);
        color.setIsActive(isActive);
        return toResponse(colorRepository.saveAndFlush(color), colorUsage(color));
    }

    /** Public: every colour (also the hidden ones: variants may still use them) with its swatch code. */
    @Transactional(readOnly = true)
    public List<ColorSwatchResponse> swatches() {
        return colorRepository.findAllByOrderByDisplayOrderAscColorNameAsc().stream()
                .map(color -> new ColorSwatchResponse(color.getColorName(), color.getHexCode()))
                .toList();
    }

    // ---------------------------------------------------------------- helpers

    private ProductSize findSize(Integer sizeId) {
        return sizeRepository.findById(sizeId).orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy size"));
    }

    private ProductColor findColor(Integer colorId) {
        return colorRepository.findById(colorId).orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy màu"));
    }

    private void rename(ProductColor color, String name) {
        String current = color.getColorName();
        if (name.equals(current)) {
            return;
        }
        refuseBadColorName(name);
        // only the case changes: still the same colour; otherwise neither a colour nor a variant may have the name already
        if (!name.equalsIgnoreCase(current)
                && (colorRepository.existsByColorNameIgnoreCase(name) || variantRepository.existsByColorIgnoreCase(name))) {
            throw new ConflictException("Màu \"" + name + "\" đã có trong danh sách");
        }
        variantRepository.renameColor(current, name);
        color.setColorName(name);
    }

    private static void refuseBadColorName(String name) {
        if (!COLOR_NAME.matcher(name).matches()) {
            throw new BadRequestException("Tên màu chỉ gồm chữ, số, khoảng trắng, dấu ' và - (tối đa 50 ký tự)");
        }
    }

    private static String normalizedHex(String hexCode) {
        String hex = hexCode == null ? "" : hexCode.trim();
        if (!HEX.matcher(hex).matches()) {
            throw new BadRequestException("Mã màu phải có dạng #RRGGBB, ví dụ #E11D48");
        }
        return hex.toUpperCase(Locale.ROOT);
    }

    private long sizeUsage(ProductSize size) {
        return usage(variantRepository.countActiveBySize()).getOrDefault(key(size.getSizeName()), 0L);
    }

    private long colorUsage(ProductColor color) {
        return usage(variantRepository.countActiveByColor()).getOrDefault(key(color.getColorName()), 0L);
    }

    /** rows of (text, count) → count by text without case (the variants store the text typed or picked back then). */
    private static Map<String, Long> usage(List<Object[]> rows) {
        Map<String, Long> counts = new HashMap<>();
        for (Object[] row : rows) {
            counts.merge(key((String) row[0]), ((Number) row[1]).longValue(), Long::sum);
        }
        return counts;
    }

    private static String key(String text) {
        return text == null ? "" : text.trim().toLowerCase(Locale.ROOT);
    }

    private static SizeResponse toResponse(ProductSize size, long variantCount) {
        return new SizeResponse(size.getSizeId(), size.getSizeName(), size.getDisplayOrder(), size.getIsActive(),
                variantCount, size.getCreatedAt());
    }

    private static ColorResponse toResponse(ProductColor color, long variantCount) {
        return new ColorResponse(color.getColorId(), color.getColorName(), color.getHexCode(), color.getDisplayOrder(),
                color.getIsActive(), variantCount, color.getCreatedAt());
    }
}
