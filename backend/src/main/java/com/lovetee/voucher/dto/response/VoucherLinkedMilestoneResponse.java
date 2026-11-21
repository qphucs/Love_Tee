package com.lovetee.voucher.dto.response;

/** Milestone giving this voucher as its reward. */
public record VoucherLinkedMilestoneResponse(Integer milestoneId, String milestoneName, Integer requiredDays,
                                             Boolean isActive) {
}
