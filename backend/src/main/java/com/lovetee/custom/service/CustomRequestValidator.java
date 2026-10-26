package com.lovetee.custom.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.response.FieldErrorResponse;
import com.lovetee.custom.config.CustomProperties;
import com.lovetee.custom.dto.request.CustomRequestPayload;
import com.lovetee.custom.entity.CustomFont;
import com.lovetee.custom.entity.CustomPlacement;
import com.lovetee.custom.entity.CustomTextColor;
import com.lovetee.custom.entity.CustomType;
import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductVariant;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

/**
 * Business validation of a custom request (rules 3.3). Collects every problem with a field path such as
 * "items[1].textContent" (index 1 = second shirt) and throws one 400 BadRequestException.
 * Files over the size limit throw 413 immediately. No database access: the caller loads product/variants.
 */
@Component
@RequiredArgsConstructor
public class CustomRequestValidator {

    public static final int MAX_ITEMS = 2;
    public static final int MAX_WEARER_LABEL = 50;
    public static final int MAX_CUSTOMER_NOTE = 1000;

    private final CustomProperties properties;

    /** Raw file part as received (name and type are only hints; the content is checked). */
    public record UploadedFile(String fileName, String contentType, byte[] content) {
    }

    /** A shirt that passed validation, with values normalised for storage. */
    public record ValidatedItem(
            int displayOrder,
            String wearerLabel,
            ProductVariant variant,
            CustomType customType,
            CustomPlacement placement,
            String textContent,
            String fontStyle,
            String textColor,
            ImageFileInspector.InspectedImage newImage,
            boolean removeExistingImage,
            ImageFileInspector.InspectedImage newPreview,
            boolean hasImage) {

        public boolean hasText() {
            return textContent != null;
        }
    }

    /**
     * @param variants          variants requested by the payload, by id (missing = not found)
     * @param images            new design image per display order
     * @param previews          new PNG mockup per display order
     * @param existingImageUrls current image per display order (update only, empty map for creation)
     */
    public List<ValidatedItem> validate(CustomRequestPayload payload, Product product, Map<Long, ProductVariant> variants,
                                        Map<Integer, UploadedFile> images, Map<Integer, UploadedFile> previews,
                                        Map<Integer, String> existingImageUrls) {
        List<FieldErrorResponse> errors = new ArrayList<>();

        if (product == null || product.getDeletedAt() != null) {
            errors.add(new FieldErrorResponse("productId", "Sản phẩm không tồn tại"));
        } else if (!Boolean.TRUE.equals(product.getIsActive())) {
            errors.add(new FieldErrorResponse("productId", "Sản phẩm đã ngừng bán"));
        } else if (!Boolean.TRUE.equals(product.getAllowCustomization())) {
            errors.add(new FieldErrorResponse("productId", "Sản phẩm này không hỗ trợ in/thêu theo yêu cầu"));
        }

        if (payload.getCustomerNote() != null && payload.getCustomerNote().trim().length() > MAX_CUSTOMER_NOTE) {
            errors.add(new FieldErrorResponse("customerNote", "Ghi chú tối đa " + MAX_CUSTOMER_NOTE + " ký tự"));
        }

        List<CustomRequestPayload.Item> items = payload.getItems() == null ? List.of() : payload.getItems();
        if (items.isEmpty() || items.size() > MAX_ITEMS) {
            errors.add(new FieldErrorResponse("items", "Mỗi yêu cầu gồm 1 hoặc 2 áo"));
        } else {
            // display orders must be exactly 1 (one shirt) or 1 and 2 (couple set)
            Set<Integer> orders = new HashSet<>();
            items.forEach(item -> orders.add(item.getDisplayOrder()));
            Set<Integer> expected = items.size() == 1 ? Set.of(1) : Set.of(1, 2);
            if (!orders.equals(expected)) {
                errors.add(new FieldErrorResponse("items", "Thứ tự áo không hợp lệ (áo 1, áo 2)"));
            }
        }
        if (images.keySet().stream().anyMatch(order -> order > items.size())
                || previews.keySet().stream().anyMatch(order -> order > items.size())) {
            errors.add(new FieldErrorResponse("items", "Có ảnh gửi kèm cho áo không tồn tại"));
        }

        List<ValidatedItem> validated = new ArrayList<>();
        for (int index = 0; index < items.size(); index++) {
            ValidatedItem item = validateItem(index, items.get(index), product, variants, images, previews,
                    existingImageUrls, errors);
            if (item != null) {
                validated.add(item);
            }
        }

        if (!errors.isEmpty()) {
            throw new BadRequestException(errors.get(0).message(), errors);
        }
        return validated;
    }

    private ValidatedItem validateItem(int index, CustomRequestPayload.Item item, Product product,
                                       Map<Long, ProductVariant> variants, Map<Integer, UploadedFile> images,
                                       Map<Integer, UploadedFile> previews, Map<Integer, String> existingImageUrls,
                                       List<FieldErrorResponse> errors) {
        String path = "items[" + index + "].";
        int errorsBefore = errors.size();
        int order = item.getDisplayOrder() == null ? index + 1 : item.getDisplayOrder();

        // wearer label
        String wearerLabel = trimToNull(item.getWearerLabel());
        if (wearerLabel != null && wearerLabel.length() > MAX_WEARER_LABEL) {
            errors.add(new FieldErrorResponse(path + "wearerLabel", "Tên người mặc tối đa " + MAX_WEARER_LABEL + " ký tự"));
        }

        // variant: must exist, belong to the product and be on sale
        ProductVariant variant = item.getVariantId() == null ? null : variants.get(item.getVariantId());
        if (variant == null) {
            errors.add(new FieldErrorResponse(path + "variantId", "Vui lòng chọn màu và size hợp lệ"));
        } else if (product != null && !Objects.equals(variant.getProduct().getProductId(), product.getProductId())) {
            errors.add(new FieldErrorResponse(path + "variantId", "Màu/size không thuộc sản phẩm này"));
        } else if (!Boolean.TRUE.equals(variant.getIsActive())) {
            errors.add(new FieldErrorResponse(path + "variantId", "Màu/size này đã ngừng bán"));
        }

        // type and placement
        CustomType type = CustomType.fromCode(item.getCustomType()).orElse(null);
        if (type == null) {
            errors.add(new FieldErrorResponse(path + "customType", "Vui lòng chọn kiểu In hoặc Thêu"));
        }
        CustomPlacement placement = CustomPlacement.fromCode(item.getPlacement()).orElse(null);
        if (placement == null) {
            errors.add(new FieldErrorResponse(path + "placement", "Vui lòng chọn vị trí in/thêu"));
        } else if (type != null && !placement.allows(type)) {
            errors.add(new FieldErrorResponse(path + "placement",
                    type.getLabel() + " không áp dụng cho vị trí \"" + placement.getLabel() + "\""));
        }

        // text, font, colour
        String text = trimToNull(item.getTextContent());
        String font = null;
        String color = null;
        if (text != null) {
            int maxLength = type == CustomType.EMBROIDERY ? properties.maxTextEmbroidery() : properties.maxTextPrint();
            int length = text.codePointCount(0, text.length());
            if (length > maxLength) {
                errors.add(new FieldErrorResponse(path + "textContent", String.format("Chữ %s tối đa %d ký tự (hiện %d)",
                        type == CustomType.EMBROIDERY ? "thêu" : "in", maxLength, length)));
            }
            font = trimToNull(item.getFontStyle());
            if (font == null) {
                errors.add(new FieldErrorResponse(path + "fontStyle", "Vui lòng chọn font chữ"));
            } else if (CustomFont.fromKey(font).isEmpty()) {
                errors.add(new FieldErrorResponse(path + "fontStyle", "Font chữ không hợp lệ"));
            }
            color = trimToNull(item.getTextColor());
            if (color != null) {
                if (!CustomTextColor.isAllowed(color)) {
                    errors.add(new FieldErrorResponse(path + "textColor", "Màu chữ không nằm trong bảng màu"));
                } else {
                    color = CustomTextColor.normalize(color);
                }
            }
        }

        // image: new file, or the current one kept (update), unless removed
        ImageFileInspector.InspectedImage newImage = null;
        UploadedFile imageFile = images.get(order);
        if (imageFile != null) {
            try {
                newImage = ImageFileInspector.inspectDesignImage(imageFile.fileName(), imageFile.contentType(),
                        imageFile.content(), properties.maxImageBytes(), properties.minImagePx());
            } catch (ImageFileInspector.InvalidImageException e) {
                errors.add(new FieldErrorResponse(path + "image", e.getMessage()));
            }
        }
        boolean removeExisting = Boolean.TRUE.equals(item.getRemoveImage());
        boolean keepsExisting = existingImageUrls.get(order) != null && !removeExisting && imageFile == null;
        boolean hasImage = imageFile != null || keepsExisting;

        if (type == CustomType.EMBROIDERY && hasImage) {
            errors.add(new FieldErrorResponse(path + "image", "Thêu chỉ áp dụng cho chữ, vui lòng bỏ ảnh"));
        }
        if (text == null && !hasImage) {
            errors.add(new FieldErrorResponse(path + "textContent", "Vui lòng nhập chữ hoặc chọn ảnh cho áo " + order));
        }

        // preview mockup
        ImageFileInspector.InspectedImage newPreview = null;
        UploadedFile previewFile = previews.get(order);
        if (previewFile != null) {
            try {
                newPreview = ImageFileInspector.inspectPreview(previewFile.content(), properties.maxPreviewBytes());
            } catch (ImageFileInspector.InvalidImageException e) {
                errors.add(new FieldErrorResponse(path + "preview", e.getMessage()));
            }
        }

        if (errors.size() > errorsBefore) {
            return null;
        }
        return new ValidatedItem(order, wearerLabel, variant, type, placement, text, font, color, newImage,
                removeExisting || imageFile != null, newPreview, hasImage);
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
