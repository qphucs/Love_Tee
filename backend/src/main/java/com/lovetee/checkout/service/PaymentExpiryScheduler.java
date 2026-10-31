package com.lovetee.checkout.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Every minute: cancel the online orders that were not paid in time (see {@link PaymentExpiryService}). */
@Slf4j
@Component
@RequiredArgsConstructor
public class PaymentExpiryScheduler {

    private final PaymentExpiryService expiryService;

    @Scheduled(fixedDelayString = "${lovetee.order.expiry-check-ms:60000}",
            initialDelayString = "${lovetee.order.expiry-check-ms:60000}")
    public void cancelUnpaidOrders() {
        try {
            int cancelled = expiryService.cancelOverdue();
            if (cancelled > 0) {
                log.info("{} unpaid online order(s) cancelled", cancelled);
            }
        } catch (RuntimeException e) {
            log.error("Unpaid order job failed", e);
        }
    }
}
