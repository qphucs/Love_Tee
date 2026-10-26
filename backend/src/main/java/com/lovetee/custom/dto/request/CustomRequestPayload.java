package com.lovetee.custom.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.util.ArrayList;
import java.util.List;

/**
 * JSON part "data" of POST / PUT /custom-requests (multipart). Images travel in the file parts
 * item1Image, item2Image, item1Preview, item2Preview. Prices are never accepted from the client.
 */
@Data
public class CustomRequestPayload {

    @NotNull(message = "Vui lòng chọn sản phẩm")
    private Long productId;

    /** Optional couple profile; the customer must be its owner or partner and it must be active. */
    private Integer coupleId;

    @Size(max = 1000, message = "Ghi chú tối đa 1000 ký tự")
    private String customerNote;

    @Valid
    @NotEmpty(message = "Yêu cầu phải có ít nhất 1 áo")
    @Size(max = 2, message = "Mỗi yêu cầu tối đa 2 áo")
    private List<Item> items = new ArrayList<>();

    @Data
    public static class Item {

        /** 1 = first shirt, 2 = second shirt. */
        @NotNull(message = "Thiếu thứ tự áo")
        private Integer displayOrder;

        @Size(max = 50, message = "Tên người mặc tối đa 50 ký tự")
        private String wearerLabel;

        @NotNull(message = "Vui lòng chọn màu và size")
        private Long variantId;

        /** print | embroidery */
        @NotNull(message = "Vui lòng chọn kiểu In hoặc Thêu")
        private String customType;

        /** front_center | chest_left | back_center */
        @NotNull(message = "Vui lòng chọn vị trí")
        private String placement;

        private String textContent;

        /** Key of CustomFont, required when there is text. */
        private String fontStyle;

        /** #RRGGBB from the fixed palette; empty = contrast colour. */
        private String textColor;

        /** PUT only: true removes the current image of this shirt. */
        private Boolean removeImage;
    }
}
