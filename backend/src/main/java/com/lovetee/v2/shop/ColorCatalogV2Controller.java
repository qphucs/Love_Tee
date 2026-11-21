package com.lovetee.v2.shop;

import com.lovetee.common.apidoc.ApiDocGroups;
import com.lovetee.common.response.ApiVersion;
import com.lovetee.product.dto.admin.ProductAttributeDtos.ColorSwatchResponse;
import com.lovetee.product.service.ProductAttributeService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** API v2, public: the colour of each swatch the shop draws (the admin picks the code in "Size & màu sắc"). */
@RestController
@RequestMapping(ApiVersion.V2)
@RequiredArgsConstructor
public class ColorCatalogV2Controller {

    private final ProductAttributeService attributeService;

    @Tag(name = ApiDocGroups.CATALOG)
    @Operation(summary = "Mã màu của các màu sản phẩm",
            description = "Mảng { name, hexCode }, không phân trang, công khai: cửa hàng vẽ ô màu theo mã này.")
    @GetMapping("/product-colors")
    public List<ColorSwatchResponse> productColors() {
        return attributeService.swatches();
    }
}
