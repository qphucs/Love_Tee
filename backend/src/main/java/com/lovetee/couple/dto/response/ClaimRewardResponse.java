package com.lovetee.couple.dto.response;

/**
 * POST /couple-milestone-rewards/{rewardId}/claim. voucher: issued voucher (voucher reward); rewardPoints and
 * sharedPoints: points reward; message: what the customer received.
 */
public record ClaimRewardResponse(CoupleRewardResponse reward, RewardVoucherResponse voucher, Integer rewardPoints,
                                  Integer sharedPoints, String message) {
}
