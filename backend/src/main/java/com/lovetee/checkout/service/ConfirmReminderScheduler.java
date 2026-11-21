package com.lovetee.checkout.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Every 10 minutes: remind the admins of online orders waiting too long for confirmation (see {@link ConfirmReminderService}). */
@Slf4j
@Component
@RequiredArgsConstructor
public class ConfirmReminderScheduler {

    private final ConfirmReminderService reminderService;

    @Scheduled(fixedDelayString = "${lovetee.order.confirm-reminder-check-ms:600000}",
            initialDelayString = "${lovetee.order.confirm-reminder-check-ms:600000}")
    public void remindAdmins() {
        try {
            int reminded = reminderService.remindOverdue();
            if (reminded > 0) {
                log.info("{} online order(s) waiting for confirmation reminded to the admins", reminded);
            }
        } catch (RuntimeException e) {
            log.error("Confirmation reminder job failed", e);
        }
    }
}
