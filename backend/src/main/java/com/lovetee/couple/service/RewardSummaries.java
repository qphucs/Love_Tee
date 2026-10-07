package com.lovetee.couple.service;

import com.lovetee.common.util.MoneyFormat;
import com.lovetee.couple.entity.Milestone;
import com.lovetee.couple.entity.MilestoneRewardType;
import com.lovetee.voucher.entity.Voucher;
import com.lovetee.voucher.service.VoucherDiscountCalculator;
import com.lovetee.voucher.service.VoucherService;

import java.math.BigDecimal;
import java.util.Locale;

/** Customer-facing text of a milestone reward, e.g. "Voucher giảm 10% tối đa 100.000 ₫, hạn 30 ngày". */
public final class RewardSummaries {

    private RewardSummaries() {
    }

    /** voucher: the milestone's template voucher (may be null when it was not loaded or no longer exists). */
    public static String of(Milestone milestone, Voucher voucher) {
        if (!MilestoneRewardType.isValid(milestone.getRewardType())) {
            return milestone.getRewardType();
        }
        return switch (milestone.rewardTypeEnum()) {
            case VOUCHER -> voucher == null ? "Voucher quà tặng" : voucherText(voucher, milestone.getVoucherValidDays());
            case POINTS -> milestone.getRewardPoints() == null ? "Điểm thưởng cho cặp đôi"
                    : "+" + milestone.getRewardPoints() + " điểm chung";
            case GIFT -> "Quà tặng từ shop";
        };
    }

    private static String voucherText(Voucher voucher, Integer validDays) {
        String description = VoucherDiscountCalculator.describe(voucher);
        StringBuilder text = new StringBuilder("Voucher ")
                .append(description.substring(0, 1).toLowerCase(Locale.ROOT)).append(description.substring(1));
        BigDecimal min = voucher.getMinInvoiceValue();
        if (min != null && min.signum() > 0) {
            text.append(" cho đơn từ ").append(MoneyFormat.vnd(min));
        }
        text.append(", hạn ").append(validDays == null ? VoucherService.DEFAULT_MILESTONE_VALID_DAYS : validDays)
                .append(" ngày");
        return text.toString();
    }
}
