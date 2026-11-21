package com.lovetee.notification.controller;

import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.notification.dto.response.NotificationResponse;
import com.lovetee.notification.service.NotificationService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/** Notifications of the signed-in account (any role). Only the caller's own notifications are reachable. */
@Tag(name = ApiDocGroups.NOTIFY, description = ApiDocGroups.NOTIFY_DESC)
@RestController
@RequestMapping("/api/v1/me/notifications")
@RequiredArgsConstructor
public class NotificationController {

    private final NotificationService notificationService;
    private final SecurityUtils securityUtils;

    @Operation(summary = "Thông báo của tôi",
            description = "Phân trang, mới nhất trước.")
    @GetMapping
    public ApiResponse<PageResponse<NotificationResponse>> getMyNotifications(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(notificationService.getMyNotifications(securityUtils.getCurrentAccountId(), page, size));
    }

    @Operation(summary = "Số thông báo chưa đọc")
    @GetMapping("/unread-count")
    public ApiResponse<Map<String, Long>> getUnreadCount() {
        return ApiResponse.success(Map.of("unreadCount", notificationService.countUnread(securityUtils.getCurrentAccountId())));
    }

    @Operation(summary = "Đánh dấu đã đọc một thông báo")
    @PutMapping("/{notificationId}/read")
    public ApiResponse<NotificationResponse> markAsRead(@PathVariable Long notificationId) {
        return ApiResponse.success(notificationService.markAsRead(securityUtils.getCurrentAccountId(), notificationId));
    }

    @Operation(summary = "Đánh dấu đã đọc tất cả")
    @PutMapping("/read-all")
    public ApiResponse<Map<String, Integer>> markAllAsRead() {
        int updated = notificationService.markAllAsRead(securityUtils.getCurrentAccountId());
        return ApiResponse.success(Map.of("updatedCount", updated));
    }
}
