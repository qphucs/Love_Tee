package com.lovetee.notification.service;

import com.lovetee.account.AccountRepository;
import com.lovetee.notification.entity.Notification;
import com.lovetee.notification.mapper.NotificationMapper;
import com.lovetee.notification.repository.NotificationRepository;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class NotificationUnreadFilterTest {

    private final NotificationRepository repository = mock(NotificationRepository.class);
    private final NotificationService service = new NotificationService(repository, mock(AccountRepository.class),
            new NotificationMapper());

    @Test
    void theUnreadFilterOnlyAsksForNotificationsNotReadYet() {
        Notification unread = Notification.builder().notificationId(1L).accountId(5).title("Đã hoàn tiền")
                .type(com.lovetee.notification.entity.NotificationType.INVOICE_STATUS).isRead(false).build();
        when(repository.findByAccountIdAndIsReadFalse(eq(5), any(Pageable.class))).thenReturn(new PageImpl<>(List.of(unread)));

        var page = service.getMyNotifications(5, 0, 10, true);

        assertThat(page.getItems()).hasSize(1);
        assertThat(page.getItems().get(0).getIsRead()).isFalse();
        verify(repository, never()).findByAccountId(any(), any());
    }

    @Test
    void withoutTheFilterEveryNotificationIsListed() {
        when(repository.findByAccountId(eq(5), any(Pageable.class))).thenReturn(new PageImpl<>(List.of()));

        service.getMyNotifications(5, 0, 10);

        verify(repository).findByAccountId(eq(5), any(Pageable.class));
        verify(repository, never()).findByAccountIdAndIsReadFalse(any(), any());
    }
}
