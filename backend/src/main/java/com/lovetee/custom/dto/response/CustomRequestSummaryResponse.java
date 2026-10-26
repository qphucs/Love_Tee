package com.lovetee.custom.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/** One card of the custom request lists (customer "my requests" and the admin list). */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CustomRequestSummaryResponse {
    private Long customRequestId;
    private String requestCode;
    private String status;
    private String statusLabel;
    private CustomRequestDetailResponse.ProductInfo product;
    private List<ItemSummary> items;
    private BigDecimal estimatedFee;
    private BigDecimal extraFee;
    private LocalDateTime quoteExpiresAt;
    private String coupleName;
    /** Admin list only. */
    private String customerName;
    private String customerPhone;
    private String invoiceCode;
    private String invoiceStatus;
    /** Admin list: submitted more than 24 hours ago and not handled yet. */
    private Boolean isOverdue;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    /** Enough to draw a small preview and a one-line description of each shirt. */
    public record ItemSummary(Integer displayOrder, String wearerLabel, String size, String color,
                              String customType, String placement, String textContent, String fontStyle,
                              String textColor, String imageUrl, String previewUrl) {
    }
}
