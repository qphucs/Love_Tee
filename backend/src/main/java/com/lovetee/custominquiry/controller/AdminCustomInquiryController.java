package com.lovetee.custominquiry.controller;

import com.lovetee.common.apidoc.ApiDocGroups;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.custominquiry.dto.CustomInquiryDtos.*;
import com.lovetee.custominquiry.service.AdminCustomInquiryService;
import com.lovetee.custominquiry.service.CustomSampleService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Locale;

/** Custom inquiries and "Mẫu khách đã làm" (admin only, enforced by ApiAccessRules /api/v1/admin/**). */
@Tag(name = ApiDocGroups.ADMIN_CUSTOM, description = ApiDocGroups.ADMIN_CUSTOM_DESC)
@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
public class AdminCustomInquiryController {

    private final AdminCustomInquiryService inquiryService;
    private final CustomSampleService sampleService;
    private final SecurityUtils securityUtils;

    @Operation(summary = "Danh sách yêu cầu custom",
            description = "tab: pending (yêu cầu mới, chờ lâu nhất lên đầu) | processed (đã xử lý, mới xử lý trước); "
                    + "status (tab processed): accepted | cancelled; keyword: mã LTC, tên, SĐT, Zalo; "
                    + "fromDate / toDate (yyyy-MM-dd): ngày gửi yêu cầu.")
    @GetMapping("/custom-inquiries")
    public ApiResponse<PageResponse<InquirySummary>> search(@RequestParam(defaultValue = "pending") String tab,
                                                            @RequestParam(required = false) String status,
                                                            @RequestParam(required = false) String keyword,
                                                            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
                                                            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
                                                            @RequestParam(defaultValue = "0") int page,
                                                            @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(inquiryService.search(parseTab(tab), status, keyword, fromDate, toDate, page, size));
    }

    @Operation(summary = "Số liệu yêu cầu custom", description = "Mới trong ngày, quá 24h chưa xử lý và số yêu cầu theo trạng thái.")
    @GetMapping("/custom-inquiries/stats")
    public ApiResponse<StatsView> getStats() {
        return ApiResponse.success(inquiryService.getStats());
    }

    @Operation(summary = "Chi tiết yêu cầu custom")
    @GetMapping("/custom-inquiries/{inquiryId}")
    public ApiResponse<InquiryDetail> getDetail(@PathVariable Integer inquiryId) {
        return ApiResponse.success(inquiryService.getDetail(inquiryId));
    }

    @Operation(summary = "Ảnh tham khảo của yêu cầu custom")
    @GetMapping("/custom-inquiries/{inquiryId}/images/{imageId}")
    public ResponseEntity<Resource> getImage(@PathVariable Integer inquiryId, @PathVariable Integer imageId) {
        return CustomInquiryController.image(inquiryService.getImage(inquiryId, imageId));
    }

    @Operation(summary = "Xác nhận tiếp nhận yêu cầu custom", description = "Chỉ yêu cầu chờ xác nhận; khách nhận thông báo.")
    @PutMapping("/custom-inquiries/{inquiryId}/accept")
    public ApiResponse<InquiryDetail> accept(@PathVariable Integer inquiryId) {
        return new ApiResponse<>(true, "Đã xác nhận tiếp nhận yêu cầu",
                inquiryService.accept(securityUtils.getCurrentAccountId(), inquiryId));
    }

    @Operation(summary = "Hủy yêu cầu custom", description = "Chỉ yêu cầu chờ xác nhận; bắt buộc lý do, khách nhận thông báo kèm lý do.")
    @PutMapping("/custom-inquiries/{inquiryId}/cancel")
    public ApiResponse<InquiryDetail> cancel(@PathVariable Integer inquiryId, @Valid @RequestBody CancelRequest request) {
        return new ApiResponse<>(true, "Đã hủy yêu cầu",
                inquiryService.cancel(securityUtils.getCurrentAccountId(), inquiryId, request.getReason()));
    }

    @Operation(summary = "Mẫu khách đã làm", description = "Mọi mẫu, cả mẫu đang ẩn.")
    @GetMapping("/custom-samples")
    public ApiResponse<List<SampleView>> getSamples() {
        return ApiResponse.success(sampleService.getAll());
    }

    @Operation(summary = "Thêm mẫu khách đã làm", description = "imageUrl: đường dẫn trả về khi tải ảnh lên thư mục custom-samples.")
    @PostMapping("/custom-samples")
    public ApiResponse<SampleView> createSample(@Valid @RequestBody SampleRequest request) {
        return new ApiResponse<>(true, "Đã thêm mẫu", sampleService.create(request));
    }

    @Operation(summary = "Sửa / ẩn mẫu khách đã làm", description = "Mẫu không bị xoá, chỉ ẩn khỏi trang custom.")
    @PutMapping("/custom-samples/{sampleId}")
    public ApiResponse<SampleView> updateSample(@PathVariable Integer sampleId, @Valid @RequestBody SampleRequest request) {
        return new ApiResponse<>(true, "Đã cập nhật mẫu", sampleService.update(sampleId, request));
    }

    private static AdminCustomInquiryService.Tab parseTab(String tab) {
        try {
            return AdminCustomInquiryService.Tab.valueOf(tab.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new BadRequestException("Tab không hợp lệ: " + tab);
        }
    }
}
