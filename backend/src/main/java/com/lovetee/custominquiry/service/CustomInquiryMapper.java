package com.lovetee.custominquiry.service;

import com.lovetee.custominquiry.dto.CustomInquiryDtos.*;
import com.lovetee.custominquiry.entity.CustomInquiry;
import com.lovetee.custominquiry.entity.CustomSample;

import java.time.LocalDateTime;
import java.util.Map;

/** Builds the views of custom inquiries (call inside a transaction: images are lazy). */
final class CustomInquiryMapper {

    static final int OVERDUE_HOURS = 24;
    private static final int PREVIEW_LENGTH = 120;

    private static final Map<String, String> STATUS_LABELS = Map.of(
            CustomInquiry.PENDING, "Chờ xác nhận",
            CustomInquiry.ACCEPTED, "Đã tiếp nhận",
            CustomInquiry.CANCELLED, "Đã hủy");

    private CustomInquiryMapper() {
    }

    static String statusLabel(String status) {
        return STATUS_LABELS.getOrDefault(status, status);
    }

    /** Still waiting for the shop more than 24 hours after it was sent. */
    static boolean isOverdue(CustomInquiry inquiry, LocalDateTime now) {
        return CustomInquiry.PENDING.equals(inquiry.getStatus())
                && inquiry.getCreatedAt().isBefore(now.minusHours(OVERDUE_HOURS));
    }

    static InquirySummary toSummary(CustomInquiry inquiry, LocalDateTime now) {
        String description = inquiry.getDescription();
        return InquirySummary.builder()
                .inquiryId(inquiry.getInquiryId())
                .inquiryCode(inquiry.getInquiryCode())
                .status(inquiry.getStatus())
                .statusLabel(statusLabel(inquiry.getStatus()))
                .quantityType(inquiry.getQuantityType())
                .groupSize(inquiry.getGroupSize())
                .customStyle(inquiry.getCustomStyle())
                .descriptionPreview(description.length() <= PREVIEW_LENGTH ? description
                        : description.substring(0, PREVIEW_LENGTH) + "…")
                .contactName(inquiry.getContactName())
                .contactPhone(inquiry.getContactPhone())
                .imageCount(inquiry.getImages().size())
                .sampleTitle(inquiry.getSampleTitle())
                .neededBy(inquiry.getNeededBy())
                .overdue(isOverdue(inquiry, now))
                .processedAt(inquiry.getProcessedAt())
                .createdAt(inquiry.getCreatedAt())
                .build();
    }

    static InquiryDetail toDetail(CustomInquiry inquiry, String processedByName, LocalDateTime now) {
        return InquiryDetail.builder()
                .inquiryId(inquiry.getInquiryId())
                .inquiryCode(inquiry.getInquiryCode())
                .status(inquiry.getStatus())
                .statusLabel(statusLabel(inquiry.getStatus()))
                .quantityType(inquiry.getQuantityType())
                .groupSize(inquiry.getGroupSize())
                .sizes(inquiry.getSizes())
                .shirtColor(inquiry.getShirtColor())
                .customStyle(inquiry.getCustomStyle())
                .neededBy(inquiry.getNeededBy())
                .description(inquiry.getDescription())
                .note(inquiry.getNote())
                .contactName(inquiry.getContactName())
                .contactPhone(inquiry.getContactPhone())
                .zaloPhone(inquiry.getZaloPhone())
                .sampleId(inquiry.getSampleId())
                .sampleTitle(inquiry.getSampleTitle())
                .sampleImageUrl(inquiry.getSampleImageUrl())
                .images(inquiry.getImages().stream()
                        .map(image -> new ImageView(image.getImageId(), image.getContentType(), image.getFileSize()))
                        .toList())
                .cancelReason(inquiry.getCancelReason())
                .processedByName(processedByName)
                .processedAt(inquiry.getProcessedAt())
                .overdue(isOverdue(inquiry, now))
                .createdAt(inquiry.getCreatedAt())
                .updatedAt(inquiry.getUpdatedAt())
                .build();
    }

    static SampleView toSample(CustomSample sample) {
        return new SampleView(sample.getSampleId(), sample.getTitle(), sample.getImageUrl(), sample.getDisplayOrder(),
                sample.getIsActive());
    }
}
