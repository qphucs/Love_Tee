package com.lovetee.custom.controller;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.custom.dto.request.CancelCustomRequestRequest;
import com.lovetee.custom.dto.request.CustomCheckoutRequest;
import com.lovetee.custom.dto.request.CustomRequestPayload;
import com.lovetee.custom.dto.response.*;
import com.lovetee.custom.service.CustomInvoiceService;
import com.lovetee.custom.service.CustomRequestService;
import com.lovetee.custom.service.CustomRequestValidator;
import com.lovetee.voucher.dto.response.AvailableVoucherResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/**
 * Custom Couple T-shirt — customer endpoints, plus the detail/timeline shared with staff
 * (access is checked in the service: other customers' requests answer 404).
 */
@Tag(name = ApiDocGroups.CUSTOM, description = ApiDocGroups.CUSTOM_DESC)
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class CustomRequestController {

    private final CustomRequestService customRequestService;
    private final CustomInvoiceService customInvoiceService;
    private final SecurityUtils securityUtils;

    /** Public: types, placements, fonts, text colours, active fees and limits. */
    @Operation(summary = "Tuỳ chọn thiết kế",
            description = "Công khai: kiểu in, vị trí, font, màu chữ, phí và giới hạn đang áp dụng.")
    @GetMapping("/custom-requests/options")
    public ApiResponse<CustomOptionsResponse> getOptions() {
        return ApiResponse.success(customRequestService.getOptions());
    }

    @Operation(summary = "Gửi yêu cầu custom",
            description = "multipart/form-data: phần data (JSON) + ảnh thiết kế và ảnh xem trước của từng áo.")
    @PostMapping(value = "/custom-requests", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<CustomRequestCreatedResponse> create(
            @Valid @RequestPart("data") CustomRequestPayload data,
            @RequestPart(value = "item1Image", required = false) MultipartFile item1Image,
            @RequestPart(value = "item2Image", required = false) MultipartFile item2Image,
            @RequestPart(value = "item1Preview", required = false) MultipartFile item1Preview,
            @RequestPart(value = "item2Preview", required = false) MultipartFile item2Preview) {
        CustomRequestCreatedResponse created = customRequestService.create(securityUtils.getCurrentUser(), data,
                files(item1Image, item2Image), files(item1Preview, item2Preview));
        return new ApiResponse<>(true, "Đã gửi yêu cầu custom", created);
    }

    /** Same format as POST; items without a new file keep their image unless removeImage = true. */
    @Operation(summary = "Sửa yêu cầu custom",
            description = "Cùng định dạng với lúc tạo; áo không gửi ảnh mới thì giữ ảnh cũ (trừ khi removeImage = true).")
    @PutMapping(value = "/custom-requests/{customRequestId}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<CustomRequestCreatedResponse> update(
            @PathVariable Long customRequestId,
            @Valid @RequestPart("data") CustomRequestPayload data,
            @RequestPart(value = "item1Image", required = false) MultipartFile item1Image,
            @RequestPart(value = "item2Image", required = false) MultipartFile item2Image,
            @RequestPart(value = "item1Preview", required = false) MultipartFile item1Preview,
            @RequestPart(value = "item2Preview", required = false) MultipartFile item2Preview) {
        CustomRequestCreatedResponse updated = customRequestService.update(securityUtils.getCurrentUser(), customRequestId,
                data, files(item1Image, item2Image), files(item1Preview, item2Preview));
        return new ApiResponse<>(true, "Đã cập nhật yêu cầu custom", updated);
    }

    @Operation(summary = "Khách huỷ yêu cầu custom")
    @PutMapping("/custom-requests/{customRequestId}/cancel")
    public ApiResponse<CustomRequestDetailResponse> cancel(
            @PathVariable Long customRequestId,
            @Valid @RequestBody(required = false) CancelCustomRequestRequest body) {
        CustomRequestDetailResponse detail = customRequestService.cancel(securityUtils.getCurrentUser(), customRequestId,
                body != null ? body.getReason() : null);
        return new ApiResponse<>(true, "Đã hủy yêu cầu custom", detail);
    }

    /** status: one or more codes separated by commas; sorted by updatedAt desc. */
    @Operation(summary = "Yêu cầu custom của tôi",
            description = "status: một hoặc nhiều mã, cách nhau dấu phẩy. Mới cập nhật trước.")
    @GetMapping("/me/custom-requests")
    public ApiResponse<PageResponse<CustomRequestSummaryResponse>> getMyRequests(
            @RequestParam(required = false) List<String> status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(customRequestService.getMyRequests(securityUtils.getCurrentUser(), status, page, size));
    }

    @Operation(summary = "Chi tiết yêu cầu custom",
            description = "Chủ yêu cầu hoặc admin.")
    @GetMapping("/custom-requests/{customRequestId}")
    public ApiResponse<CustomRequestDetailResponse> getDetail(@PathVariable Long customRequestId) {
        return ApiResponse.success(customRequestService.getDetail(securityUtils.getCurrentUser(), customRequestId));
    }

    @Operation(summary = "Lịch sử trạng thái yêu cầu custom",
            description = "Chủ yêu cầu hoặc admin.")
    @GetMapping("/custom-requests/{customRequestId}/histories")
    public ApiResponse<List<CustomRequestHistoryResponse>> getHistories(@PathVariable Long customRequestId) {
        return ApiResponse.success(customRequestService.getHistories(securityUtils.getCurrentUser(), customRequestId));
    }

    @Operation(summary = "Xem trước đơn custom",
            description = "Tạm tính, phí custom, phí ship, giảm giá.")
    @PostMapping("/custom-requests/{customRequestId}/checkout-preview")
    public ApiResponse<CustomCheckoutPreviewResponse> checkoutPreview(
            @PathVariable Long customRequestId,
            @Valid @RequestBody(required = false) CustomCheckoutRequest body) {
        return ApiResponse.success(customInvoiceService.preview(securityUtils.getCurrentUser(), customRequestId, body));
    }

    /** Voucher picker of the custom order (one code): discount for its goods or the reason a voucher cannot be used. */
    @Operation(summary = "Voucher dùng được cho đơn custom",
            description = "Một mã cho mỗi đơn custom; kèm số tiền giảm hoặc lý do chưa dùng được.")
    @GetMapping("/custom-requests/{customRequestId}/vouchers")
    public ApiResponse<List<AvailableVoucherResponse>> getVouchers(@PathVariable Long customRequestId) {
        return ApiResponse.success(customInvoiceService.voucherOptions(securityUtils.getCurrentUser(), customRequestId));
    }

    @Operation(summary = "Đặt đơn từ yêu cầu custom đã duyệt")
    @PostMapping("/custom-requests/{customRequestId}/invoice")
    public ApiResponse<CustomInvoiceCreatedResponse> createInvoice(
            @PathVariable Long customRequestId,
            @Valid @RequestBody CustomCheckoutRequest body) {
        CustomInvoiceCreatedResponse invoice = customInvoiceService.createInvoice(securityUtils.getCurrentUser(),
                customRequestId, body);
        return new ApiResponse<>(true, "Đặt hàng thành công", invoice);
    }

    /** File parts by shirt order (1, 2); empty parts are ignored. */
    private static Map<Integer, CustomRequestValidator.UploadedFile> files(MultipartFile first, MultipartFile second) {
        Map<Integer, CustomRequestValidator.UploadedFile> files = new HashMap<>();
        put(files, 1, first);
        put(files, 2, second);
        return files;
    }

    private static void put(Map<Integer, CustomRequestValidator.UploadedFile> files, int order, MultipartFile file) {
        if (file == null || file.isEmpty()) {
            return;
        }
        try {
            files.put(order, new CustomRequestValidator.UploadedFile(file.getOriginalFilename(), file.getContentType(),
                    file.getBytes()));
        } catch (IOException e) {
            throw new BadRequestException("Không đọc được file tải lên");
        }
    }
}
