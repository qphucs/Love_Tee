package com.lovetee.wallet.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Every minute: top-up orders past their 30 minutes become expired (money arriving later is still credited, late). */
@Slf4j
@Component
@RequiredArgsConstructor
public class TopupExpiryJob {

    private final TopupService topupService;

    @Scheduled(fixedDelayString = "${app.payment.expiry-check-ms:60000}", initialDelay = 30_000)
    public void expireOverdue() {
        int expired = topupService.expireOverdue();
        if (expired > 0) {
            log.info("{} top-up order(s) expired", expired);
        }
    }
}
