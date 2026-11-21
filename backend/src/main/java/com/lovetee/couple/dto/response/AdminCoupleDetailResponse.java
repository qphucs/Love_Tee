package com.lovetee.couple.dto.response;

import java.time.LocalDateTime;
import java.util.List;

/**
 * GET /admin/couples/{id}: the couple, its rewards, the vouchers it received, its point history and what the shop knows
 * about it (orders since pairing, sizes, next moment to congratulate; null before pairing). Read only.
 */
public record AdminCoupleDetailResponse(AdminCoupleSummaryResponse couple, List<CoupleRewardResponse> rewards,
                                        List<AdminCoupleVoucherResponse> vouchers,
                                        List<CouplePointLogResponse> pointLogs, LocalDateTime serverNow,
                                        CoupleInsightResponse insight) {
}
