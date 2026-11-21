package com.lovetee.couple.dto.response;

import java.time.LocalDateTime;

/** Voucher issued for a claimed milestone. status is the effective one (expired once its date passed). */
public record RewardVoucherResponse(Integer customerVoucherId, String code, String title, String summary,
                                    String status, LocalDateTime expiresAt) {
}
