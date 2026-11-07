package com.lovetee.custominquiry.dto;

import jakarta.validation.constraints.*;
import lombok.Builder;
import lombok.Data;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/** Requests and views of custom inquiries and samples. */
public final class CustomInquiryDtos {

    private CustomInquiryDtos() {
    }

    /** JSON part "data" of POST /custom-inquiries; the images travel in the file parts "images". */
    @Data
    public static class InquiryRequest {

        @NotBlank(message = "Vui lòng chọn số lượng áo")
        @Pattern(regexp = "single|couple|group", message = "Số lượng áo không hợp lệ")
        private String quantityType;

        /** Number of shirts of a group order. */
        @Min(value = 3, message = "Áo nhóm từ 3 áo trở lên")
        @Max(value = 500, message = "Áo nhóm tối đa 500 áo, số lượng lớn hơn vui lòng gọi hotline")
        private Integer groupSize;

        @Size(max = 200, message = "Size tối đa 200 ký tự")
        private String sizes;

        @Size(max = 50, message = "Màu áo tối đa 50 ký tự")
        private String shirtColor;

        @Pattern(regexp = "print_text|print_image|embroidery|unsure", message = "Kiểu in không hợp lệ")
        private String customStyle;

        @FutureOrPresent(message = "Ngày cần nhận không được ở quá khứ")
        private LocalDate neededBy;

        @NotBlank(message = "Vui lòng mô tả yêu cầu thiết kế")
        @Size(max = 2000, message = "Yêu cầu thiết kế tối đa 2000 ký tự")
        private String description;

        @Size(max = 1000, message = "Ghi chú tối đa 1000 ký tự")
        private String note;

        @NotBlank(message = "Vui lòng nhập họ tên")
        @Size(max = 100, message = "Họ tên tối đa 100 ký tự")
        private String contactName;

        @NotBlank(message = "Vui lòng nhập số điện thoại")
        private String contactPhone;

        /** Empty = same as the phone number. */
        private String zaloPhone;

        private Integer sampleId;

        /** Random id generated once per form by the browser. */
        @Size(max = 36)
        private String clientToken;
    }

    @Data
    public static class CancelRequest {
        @NotBlank(message = "Vui lòng nhập lý do hủy")
        @Size(min = 5, max = 500, message = "Lý do hủy từ 5 đến 500 ký tự")
        private String reason;
    }

    @Data
    public static class SampleRequest {
        @NotBlank(message = "Vui lòng nhập tên mẫu")
        @Size(max = 150, message = "Tên mẫu tối đa 150 ký tự")
        private String title;

        @NotBlank(message = "Vui lòng tải ảnh mẫu")
        @Size(max = 500)
        private String imageUrl;

        @NotNull(message = "Vui lòng nhập thứ tự")
        @Min(value = 0, message = "Thứ tự từ 0")
        private Integer displayOrder;

        @NotNull
        private Boolean isActive;
    }

    public record ImageView(Integer imageId, String contentType, Long fileSize) {
    }

    public record SampleView(Integer sampleId, String title, String imageUrl, Integer displayOrder, Boolean isActive) {
    }

    /** Card of a list (customer: own inquiries; admin: every inquiry). */
    @Builder
    public record InquirySummary(Integer inquiryId, String inquiryCode, String status, String statusLabel,
                                 String quantityType, Integer groupSize, String customStyle, String descriptionPreview,
                                 String contactName, String contactPhone, int imageCount, String sampleTitle,
                                 LocalDate neededBy, boolean overdue, LocalDateTime processedAt, LocalDateTime createdAt) {
    }

    @Builder
    public record InquiryDetail(Integer inquiryId, String inquiryCode, String status, String statusLabel,
                                String quantityType, Integer groupSize, String sizes, String shirtColor, String customStyle,
                                LocalDate neededBy, String description, String note,
                                String contactName, String contactPhone, String zaloPhone,
                                Integer sampleId, String sampleTitle, String sampleImageUrl,
                                List<ImageView> images, String cancelReason, String processedByName,
                                LocalDateTime processedAt, boolean overdue, LocalDateTime createdAt, LocalDateTime updatedAt) {
    }

    public record CreatedView(Integer inquiryId, String inquiryCode, String status) {
    }

    /** Public options of the custom page: limits, hotline and the active samples. */
    public record OptionsView(int maxImages, int maxImageMb, int maxPendingPerCustomer, String hotline,
                              List<SampleView> samples) {
    }

    /** Admin cards and tab counters. */
    public record StatsView(long newToday, long overdue, long pending, long accepted, long cancelled) {
    }
}
