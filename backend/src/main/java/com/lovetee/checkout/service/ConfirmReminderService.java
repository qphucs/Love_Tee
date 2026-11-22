package com.lovetee.checkout.service;

import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.repository.InvoiceRepository;
import com.lovetee.common.util.MoneyFormat;
import com.lovetee.notification.entity.NotificationRefType;
import com.lovetee.notification.entity.NotificationType;
import com.lovetee.notification.service.NotificationService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;

/**
 * Online orders waiting for the admin's confirmation for too long (lovetee.order.confirm-reminder-hours, 24 by default):
 * every admin gets one notification per order. Nothing is cancelled. Orders that wait for a bank transfer are left out,
 * they expire on their own.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ConfirmReminderService {

    private final InvoiceRepository invoiceRepository;
    private final NotificationService notificationService;
    private final Clock clock;

    @Value("${lovetee.order.confirm-reminder-hours:24}")
    private long reminderHours = 24;

    /** Reminds the admins of every order due; returns how many orders were reminded. */
    @Transactional
    public int remindOverdue() {
        LocalDateTime now = LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
        List<Invoice> due = invoiceRepository.findDueConfirmReminder(now.minusHours(reminderHours));
        for (Invoice invoice : due) {
            notificationService.notifyStaff(NotificationType.INVOICE_STATUS,
                    "Đơn " + invoice.getInvoiceCode() + " chờ xác nhận quá " + reminderHours + " giờ",
                    "Đơn online " + MoneyFormat.vnd(invoice.getGrandTotal()) + " đặt lúc " + invoice.getCreatedAt().toLocalDate()
                            + " vẫn chưa được xác nhận. Kiểm tra hàng tại quầy rồi xác nhận, hoặc huỷ nếu hết hàng.",
                    NotificationRefType.INVOICE, invoice.getInvoiceId());
            invoice.setConfirmRemindedAt(now);
        }
        invoiceRepository.saveAll(due);
        return due.size();
    }
}
