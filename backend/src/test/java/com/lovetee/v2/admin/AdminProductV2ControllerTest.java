package com.lovetee.v2.admin;

import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.GlobalExceptionHandler;
import com.lovetee.product.dto.ProductVariantResponse;
import com.lovetee.product.dto.admin.AdminProductDtos.NameCheck;
import com.lovetee.product.dto.admin.ProductAttributeDtos.ColorResponse;
import com.lovetee.product.dto.admin.VariantBatchRequest;
import com.lovetee.product.service.AdminProductService;
import com.lovetee.product.service.ProductAttributeService;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Shape of API v2 for the admin product rules: the resource itself, 201 on create, 409 on a duplicate. */
class AdminProductV2ControllerTest {

    private final AdminProductService products = mock(AdminProductService.class);
    private final ProductAttributeService attributes = mock(ProductAttributeService.class);
    private final MockMvc mvc = MockMvcBuilders.standaloneSetup(new AdminProductV2Controller(products, attributes))
            .setControllerAdvice(new GlobalExceptionHandler()).build();

    @Test
    void nameCheck() throws Exception {
        when(products.checkName("Polo Couple", 5L))
                .thenReturn(new NameCheck(false, "SP000009", "Polo Couple", "Tên sản phẩm đã tồn tại: SP000009 · Polo Couple"));

        mvc.perform(get("/api/v2/admin/products/name-check").param("name", "Polo Couple").param("excludeId", "5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.available").value(false))
                .andExpect(jsonPath("$.productCode").value("SP000009"));
    }

    @Test
    void severalVariantsAreCreated() throws Exception {
        when(products.addVariants(eq(5L), any(VariantBatchRequest.class)))
                .thenReturn(List.of(ProductVariantResponse.builder().sku("SP000005-WHITE-L").build()));

        mvc.perform(post("/api/v2/admin/products/5/variants/batch").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"color\":\"White\",\"sizes\":[\"L\"]}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$[0].sku").value("SP000005-WHITE-L"));
    }

    @Test
    void noSizeIsABadRequestAndADuplicateAConflict() throws Exception {
        mvc.perform(post("/api/v2/admin/products/5/variants/batch").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"color\":\"White\",\"sizes\":[]}"))
                .andExpect(status().isBadRequest());

        when(products.addVariants(eq(5L), any(VariantBatchRequest.class))).thenThrow(new ConflictException("Sản phẩm đã có biến thể M / White"));
        mvc.perform(post("/api/v2/admin/products/5/variants/batch").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"color\":\"White\",\"sizes\":[\"M\"]}"))
                .andExpect(status().isConflict());
    }

    @Test
    void aColourIsRenamed() throws Exception {
        when(attributes.updateColor(eq(9), any()))
                .thenReturn(new ColorResponse(9, "Trắng kem", "#FFF8EC", 9, true, 2, null));

        mvc.perform(put("/api/v2/admin/product-colors/9").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Trắng kem\",\"hexCode\":\"#FFF8EC\",\"displayOrder\":9}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Trắng kem"));
    }
}
