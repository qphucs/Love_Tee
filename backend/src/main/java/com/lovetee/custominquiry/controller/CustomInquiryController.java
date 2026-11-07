package com.lovetee.custominquiry.controller;

import com.lovetee.common.apidoc.ApiDocGroups;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.custominquiry.dto.CustomInquiryDtos.*;
import com.lovetee.custominquiry.service.CustomInquiryService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

/** Custom T-shirt inquiries — customer side (and the public options of the custom page). */
@Tag(name = ApiDocGroups.CUSTOM, description = ApiDocGroups.CUSTOM_DESC)
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class CustomInquiryController {

    private final CustomInquiryService inquiryService;
    private final SecurityUtils securityUtils;

    @Operation(summary = "Tuỳ chọn trang custom",
            description = "Công khai: số ảnh và dung lượng tối đa, số yêu cầu chờ tối đa, hotline, các mẫu khách đã làm đang hiển thị.")
    @GetMapping("/custom-inquiries/options")
    public ApiResponse<OptionsView> getOptions() {
        return ApiResponse.success(inquiryService.getOptions());
    }

    @Operation(summary = "Gửi yêu cầu custom",
            description = "multipart/form-data: phần data (JSON) + nhiều phần images (JPG, PNG, WEBP, HEIC). Gửi lại cùng clientToken "
                    + "trả về yêu cầu đã tạo thay vì tạo thêm. Tối đa số yêu cầu chờ xác nhận cho mỗi khách (409).")
    @PostMapping(value = "/custom-inquiries", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<CreatedView> create(@Valid @RequestPart("data") InquiryRequest data,
                                           @RequestPart(value = "images", required = false) List<MultipartFile> images) {
        return new ApiResponse<>(true, "Đã gửi yêu cầu custom",
                inquiryService.create(securityUtils.getCurrentUser(), data, images));
    }

    @Operation(summary = "Yêu cầu custom của tôi", description = "Mới gửi trước.")
    @GetMapping("/me/custom-inquiries")
    public ApiResponse<PageResponse<InquirySummary>> getMine(@RequestParam(defaultValue = "0") int page,
                                                             @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(inquiryService.getMine(securityUtils.getCurrentUser(), page, size));
    }

    @Operation(summary = "Chi tiết yêu cầu custom của tôi", description = "Chỉ yêu cầu của chính mình (của người khác: 404).")
    @GetMapping("/me/custom-inquiries/{inquiryId}")
    public ApiResponse<InquiryDetail> getMine(@PathVariable Integer inquiryId) {
        return ApiResponse.success(inquiryService.getMine(securityUtils.getCurrentUser(), inquiryId));
    }

    @Operation(summary = "Ảnh tham khảo của yêu cầu của tôi",
            description = "Ảnh không công khai: chỉ chủ yêu cầu (và admin qua API quản trị) tải được.")
    @GetMapping("/me/custom-inquiries/{inquiryId}/images/{imageId}")
    public ResponseEntity<Resource> getMyImage(@PathVariable Integer inquiryId, @PathVariable Integer imageId) {
        return image(inquiryService.getMyImage(securityUtils.getCurrentUser(), inquiryId, imageId));
    }

    /** Private image: the browser may cache it for itself, never a shared cache. */
    static ResponseEntity<Resource> image(CustomInquiryService.ImageFile file) {
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(file.contentType()))
                .cacheControl(CacheControl.noStore().cachePrivate())
                .header("X-Content-Type-Options", "nosniff")
                .body(file.resource());
    }
}
