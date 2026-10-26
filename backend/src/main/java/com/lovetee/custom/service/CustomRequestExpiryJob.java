package com.lovetee.custom.service;

import com.lovetee.custom.repository.CustomRequestRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Every hour (first run one minute after start-up, so quotes that ended while the server was down are caught):
 * approved requests whose quote expired without an invoice in effect become "expired" and the customer is notified.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class CustomRequestExpiryJob {

    private final CustomRequestRepository customRequestRepository;
    private final CustomRequestExpiryService expiryService;

    @Scheduled(initialDelayString = "${lovetee.custom.expiry-job.initial-delay-ms:60000}",
            fixedDelayString = "${lovetee.custom.expiry-job.interval-ms:3600000}")
    public void expireQuotes() {
        List<Long> candidates = customRequestRepository.findExpirableIds(LocalDateTime.now());
        int expired = 0;
        for (Long id : candidates) {
            try {
                if (expiryService.expireIfDue(id)) {
                    expired++;
                }
            } catch (RuntimeException e) {
                log.error("Could not expire custom request {}", id, e);
            }
        }
        if (!candidates.isEmpty()) {
            log.info("Custom request expiry job: {} expired of {} candidates", expired, candidates.size());
        }
    }
}
