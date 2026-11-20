package com.lovetee.pos.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Releases inventory held by expired point-of-sale carts. */
@Slf4j
@Component
@RequiredArgsConstructor
public class PosCartExpiryScheduler {

    private final PosCartService posCartService;

    @Scheduled(fixedDelayString = "${lovetee.pos.cart-expiry-check-ms:30000}", initialDelay = 30000)
    public void releaseExpiredCarts() {
        try {
            int released = posCartService.expireOverdue();
            if (released > 0) log.info("Released {} item reservation(s) from expired POS carts", released);
        } catch (RuntimeException e) {
            log.error("POS cart expiry job failed", e);
        }
    }
}
