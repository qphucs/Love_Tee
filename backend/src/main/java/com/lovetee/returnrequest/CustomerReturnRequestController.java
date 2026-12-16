package com.lovetee.returnrequest;

import com.lovetee.common.apidoc.ApiDocGroups;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.util.SecurityUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

/** The customer's return requests of their own orders. */
@Tag(name = ApiDocGroups.CART, description = ApiDocGroups.CART_DESC)
@RestController
@RequestMapping("/api/v1/me")
@RequiredArgsConstructor
public class CustomerReturnRequestController {

    private final ReturnRequestService service;
    private final SecurityUtils securityUtils;

    @Operation(summary = "Có gửi được yêu cầu trả hàng không, và yêu cầu mới nhất của đơn")
    @GetMapping("/invoices/{invoiceId}/return-request")
    public ApiResponse<ReturnRequestDtos.CustomerState> state(@PathVariable Long invoiceId) {
        return ApiResponse.success(service.state(customerId(), invoiceId));
    }

    @Operation(summary = "Gửi yêu cầu trả hàng",
            description = "multipart: phần data (JSON { lines, reasonType defective | wrong_item | change_mind, reason, "
                    + "refundMethod, refundBankAccountId }) và images (bắt buộc khi lỗi do shop, tối đa 5).")
    @PostMapping(value = "/invoices/{invoiceId}/return-request", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<ReturnRequestDtos.View> create(@PathVariable Long invoiceId,
                                                      @Valid @RequestPart("data") ReturnRequestDtos.Create data,
                                                      @RequestPart(value = "images", required = false) List<MultipartFile> images) {
        return new ApiResponse<>(true, "Đã gửi yêu cầu trả hàng", service.create(customerId(), invoiceId, data, images));
    }

    @Operation(summary = "Huỷ yêu cầu trả hàng")
    @DeleteMapping("/return-requests/{requestId}")
    public ApiResponse<ReturnRequestDtos.View> cancel(@PathVariable Integer requestId) {
        return new ApiResponse<>(true, "Đã huỷ yêu cầu", service.cancel(customerId(), requestId));
    }

    private Long customerId() {
        return securityUtils.getCurrentUser().customerId();
    }
}
