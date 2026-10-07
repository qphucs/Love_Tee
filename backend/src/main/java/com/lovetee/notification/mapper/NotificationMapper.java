package com.lovetee.notification.mapper;

import com.lovetee.notification.dto.response.NotificationResponse;
import com.lovetee.notification.entity.Notification;
import org.springframework.stereotype.Component;

@Component
public class NotificationMapper {

    public NotificationResponse toResponse(Notification notification) {
        return NotificationResponse.builder()
                .notificationId(notification.getNotificationId())
                .type(notification.getType().getCode())
                .title(notification.getTitle())
                .content(notification.getContent())
                .refType(notification.getRefType() != null ? notification.getRefType().getCode() : null)
                .refId(notification.getRefId())
                .isRead(notification.getIsRead())
                .readAt(notification.getReadAt())
                .createdAt(notification.getCreatedAt())
                .build();
    }
}
