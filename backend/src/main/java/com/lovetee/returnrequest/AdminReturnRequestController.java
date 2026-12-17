package com.lovetee.returnrequest;

import com.lovetee.common.apidoc.ApiDocGroups;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.SecurityUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** Return requests waiting for the shop (admin). */
@Tag(name = ApiDocGroups.ADMIN_WALLET, description = ApiDocGroups.ADMIN_WALLET_DESC)
@RestController
@RequestMapping("/api/v1/admin/return-requests")
@RequiredArgsConstructor
public class AdminReturnRequestController {

    private final ReturnRequestService service;
    private final SecurityUtils securityUtils;

    @Operation(summary = "Danh sách yêu cầu trả hàng", description = "channel: online | counter (lập tại quầy); trống = cả hai.")
    @GetMapping
    public ApiResponse<PageResponse<ReturnRequestDtos.View>> search(@RequestParam(required = false) String status,
                                                                    @RequestParam(required = false) String channel,
                                                                    @RequestParam(defaultValue = "0") int page,
                                                                    @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(service.search(status, channel, page, size));
    }

    @Operation(summary = "Duyệt yêu cầu trả hàng (khách gửi hàng về)")
    @PutMapping("/{requestId}/approve")
    public ApiResponse<ReturnRequestDtos.View> approve(@PathVariable Integer requestId) {
        return new ApiResponse<>(true, "Đã duyệt yêu cầu",
                service.approve(securityUtils.getCurrentUser().accountId(), requestId));
    }

    @Operation(summary = "Từ chối yêu cầu trả hàng")
    @PutMapping("/{requestId}/reject")
    public ApiResponse<ReturnRequestDtos.View> reject(@PathVariable Integer requestId,
                                                      @Valid @RequestBody ReturnRequestDtos.RejectRequest request) {
        return new ApiResponse<>(true, "Đã từ chối yêu cầu",
                service.reject(securityUtils.getCurrentUser().accountId(), requestId, request.reason()));
    }

    @Operation(summary = "Ảnh của yêu cầu")
    @GetMapping("/{requestId}/images/{index}")
    public ResponseEntity<Resource> image(@PathVariable Integer requestId, @PathVariable int index) {
        ReturnRequestService.ImageFile file = service.image(null, requestId, index);
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(file.contentType())).body(file.resource());
    }
}
