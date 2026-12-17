package com.lovetee.notification.service;

import com.lovetee.account.Account;
import com.lovetee.account.AccountRepository;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.PageResponse;
import com.lovetee.notification.dto.response.NotificationResponse;
import com.lovetee.notification.entity.Notification;
import com.lovetee.notification.entity.NotificationRefType;
import com.lovetee.notification.entity.NotificationType;
import com.lovetee.notification.mapper.NotificationMapper;
import com.lovetee.notification.repository.NotificationRepository;
import com.lovetee.security.Roles;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

/**
 * In-site notifications shared by every module. notify/notifyStaff join the caller's transaction,
 * so a notification is only saved when the business change itself is committed.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class NotificationService {

    private static final int TITLE_MAX = 200;
    private static final int CONTENT_MAX = 500;
    private static final int MAX_PAGE_SIZE = 50;
    /** Shop-wide notices (custom requests, milestone gifts) go to the admins, who handle them. */
    private static final List<String> STAFF_ROLES = List.of(Roles.ADMIN);

    private final NotificationRepository notificationRepository;
    private final AccountRepository accountRepository;
    private final NotificationMapper notificationMapper;

    public void notify(Integer accountId, NotificationType type, String title, String content,
                       NotificationRefType refType, Long refId) {
        if (accountId == null) {
            return;
        }
        notificationRepository.save(Notification.builder()
                .accountId(accountId)
                .type(type)
                .title(truncate(title, TITLE_MAX))
                .content(truncate(content, CONTENT_MAX))
                .refType(refType)
                .refId(refId)
                .build());
    }

    /** Sends the same notification to every active admin account. */
    public void notifyStaff(NotificationType type, String title, String content,
                            NotificationRefType refType, Long refId) {
        for (Account account : accountRepository.findByRoleInAndStatus(STAFF_ROLES, "active")) {
            notify(account.getAccountId(), type, title, content, refType, refId);
        }
    }

    @Transactional(readOnly = true)
    public PageResponse<NotificationResponse> getMyNotifications(Integer accountId, int page, int size) {
        return getMyNotifications(accountId, page, size, false);
    }

    /** unreadOnly: only the ones not read yet (filter "Chưa đọc"), newest first. */
    public PageResponse<NotificationResponse> getMyNotifications(Integer accountId, int page, int size, boolean unreadOnly) {
        PageRequest pageRequest = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE),
                Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by(Sort.Direction.DESC, "notificationId")));
        return PageResponse.from(unreadOnly
                        ? notificationRepository.findByAccountIdAndIsReadFalse(accountId, pageRequest)
                        : notificationRepository.findByAccountId(accountId, pageRequest),
                notificationMapper::toResponse);
    }

    @Transactional(readOnly = true)
    public long countUnread(Integer accountId) {
        return notificationRepository.countByAccountIdAndIsReadFalse(accountId);
    }

    public NotificationResponse markAsRead(Integer accountId, Long notificationId) {
        // Another account's notification is reported as not found.
        Notification notification = notificationRepository.findByNotificationIdAndAccountId(notificationId, accountId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy thông báo"));
        if (!Boolean.TRUE.equals(notification.getIsRead())) {
            notification.setIsRead(true);
            notification.setReadAt(LocalDateTime.now());
            notificationRepository.save(notification);
        }
        return notificationMapper.toResponse(notification);
    }

    public int markAllAsRead(Integer accountId) {
        return notificationRepository.markAllAsRead(accountId, LocalDateTime.now());
    }

    private static String truncate(String value, int maxLength) {
        if (value == null) {
            return null;
        }
        return value.length() <= maxLength ? value : value.substring(0, maxLength - 1) + "…";
    }
}
