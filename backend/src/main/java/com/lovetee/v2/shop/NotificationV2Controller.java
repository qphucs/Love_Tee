package com.lovetee.v2.shop;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.response.ApiVersion;
import com.lovetee.common.response.FieldErrorResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.notification.dto.response.NotificationResponse;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.v2.common.V2Page;
import com.lovetee.v2.common.V2Paging;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/** API v2: notifications of the signed-in account (any role). */
@Tag(name = ApiDocGroups.NOTIFY, description = ApiDocGroups.NOTIFY_DESC)
@RestController
@RequestMapping(ApiVersion.V2 + "/me/notifications")
@RequiredArgsConstructor
public class NotificationV2Controller {

    private final NotificationService notificationService;
    private final SecurityUtils securityUtils;

    /** Body of PATCH: only { "read": true } (a notification cannot become unread). */
    public record NotificationPatch(@NotNull(message = "Thiếu trường read") Boolean read) {
    }

    /** Newest first. */
    @Operation(summary = "Thông báo của tôi",
            description = "Phân trang, mới nhất trước; unread=true chỉ lấy thông báo chưa đọc. v1: GET /me/notifications")
    @GetMapping
    public V2Page<NotificationResponse> list(@RequestParam(defaultValue = "0") int page,
                                             @RequestParam(defaultValue = "10") int size,
                                             @RequestParam(defaultValue = "false") boolean unread) {
        V2Paging paging = V2Paging.of(page, size);
        return V2Page.of(notificationService.getMyNotifications(securityUtils.getCurrentAccountId(), paging.page(),
                paging.size(), unread));
    }

    @Operation(summary = "Số thông báo chưa đọc",
            description = "v1: GET /me/notifications/unread-count")
    @GetMapping("/unread-count")
    public Map<String, Long> unreadCount() {
        return Map.of("unreadCount", notificationService.countUnread(securityUtils.getCurrentAccountId()));
    }

    @Operation(summary = "Đánh dấu đã đọc một thông báo",
            description = "PATCH { read: true }; read = false → 400. v1: PUT /me/notifications/{id}/read")
    @PatchMapping("/{notificationId}")
    public NotificationResponse markRead(@PathVariable Long notificationId, @Valid @RequestBody NotificationPatch patch) {
        if (!patch.read()) {
            String message = "Chỉ đánh dấu được đã đọc (read = true)";
            throw new BadRequestException(message, List.of(new FieldErrorResponse("read", message)));
        }
        return notificationService.markAsRead(securityUtils.getCurrentAccountId(), notificationId);
    }

    @Operation(summary = "Đánh dấu đã đọc tất cả",
            description = "{ updatedCount }. v1: PUT /me/notifications/read-all")
    @PostMapping("/actions/mark-all-read")
    public Map<String, Integer> markAllRead() {
        return Map.of("updatedCount", notificationService.markAllAsRead(securityUtils.getCurrentAccountId()));
    }
}
