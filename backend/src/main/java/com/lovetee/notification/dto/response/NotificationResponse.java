package com.lovetee.notification.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class NotificationResponse {
    private Long notificationId;
    /** custom_submitted, custom_approved, invoice_status... */
    private String type;
    private String title;
    private String content;
    /** custom_request | invoice | customer_voucher, or null */
    private String refType;
    private Long refId;
    private Boolean isRead;
    private LocalDateTime readAt;
    private LocalDateTime createdAt;
}
