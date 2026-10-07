package com.lovetee.notification.controller;

import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.notification.dto.response.NotificationResponse;
import com.lovetee.notification.service.NotificationService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/** Notifications of the signed-in account (any role). Only the caller's own notifications are reachable. */
@RestController
@RequestMapping("/api/v1/me/notifications")
@RequiredArgsConstructor
public class NotificationController {

    private final NotificationService notificationService;
    private final SecurityUtils securityUtils;

    @GetMapping
    public ApiResponse<PageResponse<NotificationResponse>> getMyNotifications(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(notificationService.getMyNotifications(securityUtils.getCurrentAccountId(), page, size));
    }

    @GetMapping("/unread-count")
    public ApiResponse<Map<String, Long>> getUnreadCount() {
        return ApiResponse.success(Map.of("unreadCount", notificationService.countUnread(securityUtils.getCurrentAccountId())));
    }

    @PutMapping("/{notificationId}/read")
    public ApiResponse<NotificationResponse> markAsRead(@PathVariable Long notificationId) {
        return ApiResponse.success(notificationService.markAsRead(securityUtils.getCurrentAccountId(), notificationId));
    }

    @PutMapping("/read-all")
    public ApiResponse<Map<String, Integer>> markAllAsRead() {
        int updated = notificationService.markAllAsRead(securityUtils.getCurrentAccountId());
        return ApiResponse.success(Map.of("updatedCount", updated));
    }
}
