package com.lovetee.couple.service;

import com.lovetee.couple.repository.CoupleRepository;
import com.lovetee.voucher.service.VoucherService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Daily Love Reward jobs (Asia/Ho_Chi_Minh): 00:05 grant milestones reached by active couples, 00:10 expire
 * customer vouchers and remind about milestone vouchers expiring within 3 days. Crons can be overridden with
 * lovetee.reward.milestone-cron / lovetee.reward.voucher-cron.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class LoveRewardScheduler {

    private final CoupleRepository coupleRepository;
    private final MilestoneService milestoneService;
    private final VoucherService voucherService;

    @Scheduled(cron = "${lovetee.reward.milestone-cron:0 5 0 * * *}", zone = "Asia/Ho_Chi_Minh")
    public void grantMilestones() {
        int granted = 0;
        for (Integer coupleId : coupleRepository.findActiveIds()) {
            try {
                granted += milestoneService.grantForCouple(coupleId);
            } catch (RuntimeException ex) {
                log.error("Milestone check failed for couple {}", coupleId, ex);
            }
        }
        log.info("Daily milestone check: {} reward(s) granted", granted);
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
