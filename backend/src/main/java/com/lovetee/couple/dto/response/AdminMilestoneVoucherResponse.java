package com.lovetee.couple.dto.response;

/** Template voucher of a milestone. */
public record AdminMilestoneVoucherResponse(Integer voucherId, String code, String title, Boolean isActive,
                                            Boolean isPublic) {
}
