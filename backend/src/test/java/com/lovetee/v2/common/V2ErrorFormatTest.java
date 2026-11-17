package com.lovetee.v2.common;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.GlobalExceptionHandler;
import com.lovetee.common.exception.ResourceNotFoundException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.*;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** The same exceptions answer ErrorResponse under /api/v1 (unchanged) and Problem Details under /api/v2. */
class V2ErrorFormatTest {

    record Body(@NotBlank(message = "Vui lòng nhập họ tên") String fullName) {
    }

    @RestController
    @RequestMapping({"/api/v1/demo", "/api/v2/demo"})
    static class DemoController {
        @GetMapping("/missing")
        String missing() {
            throw new ResourceNotFoundException("Không tìm thấy sản phẩm #9");
        }

        @GetMapping("/conflict")
        String conflict() {
            throw new ConflictException("Đơn đã giao, không huỷ được");
        }

        @GetMapping("/bad")
        String bad() {
            throw new BadRequestException("Trạng thái không hợp lệ");
        }

        @GetMapping("/item/{id}")
        String item(@PathVariable Long id) {
            return "ok";
        }

        @PostMapping("/body")
        String body(@Valid @RequestBody Body body) {
            return "ok";
        }

        @GetMapping("/crash")
        String crash() {
            throw new IllegalStateException("secret internal detail");
        }
    }

    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.standaloneSetup(new DemoController()).setControllerAdvice(new GlobalExceptionHandler()).build();
    }

    @Test
    void v1KeepsItsErrorResponse() throws Exception {
        mvc.perform(get("/api/v1/demo/missing"))
                .andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value("Không tìm thấy sản phẩm #9"))
                .andExpect(jsonPath("$.errors[0]").value("Không tìm thấy sản phẩm #9"))
                .andExpect(jsonPath("$.type").doesNotExist());
        mvc.perform(get("/api/v1/demo/item/abc"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Tham số yêu cầu không hợp lệ"))
                .andExpect(jsonPath("$.fieldErrors").doesNotExist());
        // v1 keeps its old answer for a wrong method
        mvc.perform(post("/api/v1/demo/missing")).andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.errorCode").value("INTERNAL_ERROR"));
    }

    @Test
    void v2AnswersProblemDetails() throws Exception {
        mvc.perform(get("/api/v2/demo/missing"))
                .andExpect(status().isNotFound())
                .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("urn:lovetee:problem:not-found"))
                .andExpect(jsonPath("$.title").value("Không tìm thấy"))
                .andExpect(jsonPath("$.status").value(404))
                .andExpect(jsonPath("$.detail").value("Không tìm thấy sản phẩm #9"))
                .andExpect(jsonPath("$.instance").value("/api/v2/demo/missing"))
                .andExpect(jsonPath("$.code").value("NOT_FOUND"))
                .andExpect(jsonPath("$.errors").doesNotExist())
                .andExpect(jsonPath("$.success").doesNotExist());
        mvc.perform(get("/api/v2/demo/conflict"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("CONFLICT"));
        mvc.perform(get("/api/v2/demo/bad"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("BAD_REQUEST"));
    }

    @Test
    void v2ValidationListsTheFields() throws Exception {
        mvc.perform(post("/api/v2/demo/body").contentType(MediaType.APPLICATION_JSON).content("{\"fullName\":\" \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.detail").value("Vui lòng nhập họ tên"))
                .andExpect(jsonPath("$.errors[0].field").value("fullName"))
                .andExpect(jsonPath("$.errors[0].message").value("Vui lòng nhập họ tên"));
        mvc.perform(get("/api/v2/demo/item/abc"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors[0].field").value("id"))
                .andExpect(jsonPath("$.detail").value(containsString("\"id\"")));
        mvc.perform(post("/api/v2/demo/body").contentType(MediaType.APPLICATION_JSON).content("{not json"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Dữ liệu gửi lên không đúng định dạng"));
    }

    @Test
    void v2WrongMethodAndMediaType() throws Exception {
        mvc.perform(delete("/api/v2/demo/missing"))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(jsonPath("$.code").value("METHOD_NOT_ALLOWED"))
                .andExpect(jsonPath("$.detail").value(containsString("GET")));
        mvc.perform(post("/api/v2/demo/body").contentType(MediaType.TEXT_PLAIN).content("x"))
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(jsonPath("$.code").value("UNSUPPORTED_MEDIA_TYPE"));
    }

    @Test
    void v2NeverLeaksInternalErrors() throws Exception {
        mvc.perform(get("/api/v2/demo/crash"))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.code").value("INTERNAL_ERROR"))
                .andExpect(jsonPath("$.detail").value(not(containsString("secret"))));
    }
}
