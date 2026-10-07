package com.lovetee.notification.repository;

import com.lovetee.notification.entity.Notification;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Optional;

@Repository
public interface NotificationRepository extends JpaRepository<Notification, Long> {

    Page<Notification> findByAccountId(Integer accountId, Pageable pageable);

    long countByAccountIdAndIsReadFalse(Integer accountId);

    Optional<Notification> findByNotificationIdAndAccountId(Long notificationId, Integer accountId);

    @Modifying
    @Query("UPDATE Notification n SET n.isRead = true, n.readAt = :readAt WHERE n.accountId = :accountId AND n.isRead = false")
    int markAllAsRead(@Param("accountId") Integer accountId, @Param("readAt") LocalDateTime readAt);
}
