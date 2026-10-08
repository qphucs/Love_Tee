package com.lovetee.couple.dto.response;

import java.time.LocalDateTime;
import java.util.List;

/** GET /admin/couples/{id}: the couple, its rewards, the vouchers it received and its point history. Read only. */
public record AdminCoupleDetailResponse(AdminCoupleSummaryResponse couple, List<CoupleRewardResponse> rewards,
                                        List<AdminCoupleVoucherResponse> vouchers,
                                        List<CouplePointLogResponse> pointLogs, LocalDateTime serverNow) {
}
