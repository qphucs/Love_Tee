package com.lovetee.couple.service;

import com.lovetee.couple.repository.CoupleRepository;
import com.lovetee.voucher.service.VoucherService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Love Day jobs (Asia/Ho_Chi_Minh).
 * Every minute: expire invitations past invite_expires_at and grant milestones reached by active couples (the same
 * idempotent MilestoneService.checkAndGrant as opening the page and check-milestones).
 * Daily 00:10: expire customer vouchers and remind about milestone vouchers expiring within 3 days.
 * Overridable with lovetee.love-day.check-ms / lovetee.reward.voucher-cron.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class LoveRewardScheduler {

    private final CoupleRepository coupleRepository;
    private final CoupleInvitationService invitationService;
    private final MilestoneService milestoneService;
    private final VoucherService voucherService;
    private final LoveDayCalculator loveDayCalculator;

    @Scheduled(fixedDelayString = "${lovetee.love-day.check-ms:60000}", initialDelayString = "${lovetee.love-day.check-ms:60000}")
    public void checkLoveDays() {
        try {
            int expired = invitationService.expireDue(loveDayCalculator.now());
            if (expired > 0) {
                log.info("{} couple invitation(s) expired", expired);
            }
        } catch (RuntimeException ex) {
            log.error("Expiring couple invitations failed", ex);
        }
        int granted = 0;
        for (Integer coupleId : coupleRepository.findActiveIds()) {
            try {
                granted += milestoneService.grantForCouple(coupleId);
            } catch (RuntimeException ex) {
                log.error("Milestone check failed for couple {}", coupleId, ex);
            }
        }
        if (granted > 0) {
            log.info("Milestone check: {} reward(s) granted", granted);
        }
    }

    @Scheduled(cron = "${lovetee.reward.voucher-cron:0 10 0 * * *}", zone = "Asia/Ho_Chi_Minh")
    public void expireVouchers() {
        try {
            int expired = voucherService.expireOverdueVouchers();
            int reminded = voucherService.remindExpiringMilestoneVouchers();
            log.info("Daily voucher job: {} expired, {} reminder(s) sent", expired, reminded);
        } catch (RuntimeException ex) {
            log.error("Daily voucher job failed", ex);
        }
    }
}
