package com.lovetee.checkout.service;

import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.repository.InvoiceRepository;
import com.lovetee.inventory.service.InMemoryStock;
import com.lovetee.notification.entity.NotificationRefType;
import com.lovetee.notification.entity.NotificationType;
import com.lovetee.notification.service.NotificationService;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Clock;
import java.util.List;

import static com.lovetee.inventory.service.InMemoryStock.NOW;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

/** Online orders waiting for confirmation for 24 hours: the admins get one reminder per order, nothing is cancelled. */
class ConfirmReminderServiceTest {

    private final InvoiceRepository invoices = mock(InvoiceRepository.class);
    private final NotificationService notifications = mock(NotificationService.class);
    private final ConfirmReminderService service = new ConfirmReminderService(invoices, notifications,
            Clock.fixed(NOW.atZone(InMemoryStock.VN).toInstant(), InMemoryStock.VN));

    private static Invoice waiting(long id, String code) {
        return Invoice.builder().invoiceId(id).invoiceCode(code).invoiceChannel("online").invoiceStatus("pending")
                .grandTotal(BigDecimal.valueOf(250_000)).createdAt(NOW.minusHours(30)).build();
    }

    @Test
    void ordersWaitingForADayAreRemindedToTheAdminsOnce() {
        Invoice first = waiting(40L, "INV40");
        Invoice second = waiting(41L, "INV41");
        when(invoices.findDueConfirmReminder(NOW.minusHours(24))).thenReturn(List.of(first, second));

        assertThat(service.remindOverdue()).isEqualTo(2);

        verify(notifications).notifyStaff(eq(NotificationType.INVOICE_STATUS), contains("INV40"), contains("chưa được xác nhận"),
                eq(NotificationRefType.INVOICE), eq(40L));
        verify(notifications).notifyStaff(eq(NotificationType.INVOICE_STATUS), contains("INV41"), contains("chưa được xác nhận"),
                eq(NotificationRefType.INVOICE), eq(41L));
        assertThat(first.getConfirmRemindedAt()).isEqualTo(NOW);
        assertThat(second.getConfirmRemindedAt()).isEqualTo(NOW);
        assertThat(first.getInvoiceStatus()).isEqualTo("pending"); // a reminder, not a cancellation
        verify(invoices).saveAll(anyList());
    }

    @Test
    void nothingDueSendsNothing() {
        when(invoices.findDueConfirmReminder(NOW.minusHours(24))).thenReturn(List.of());

        assertThat(service.remindOverdue()).isZero();

        verifyNoInteractions(notifications);
    }
}
