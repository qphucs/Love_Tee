package com.lovetee.couple.dto.response;

import java.time.LocalDateTime;

/**
 * Voucher issued for a claimed milestone. status is the effective one (expired once its date passed).
 * label: "LOVE365 - Giảm 10%" (code and value shown to the customer).
 */
public record RewardVoucherResponse(Integer customerVoucherId, String code, String title, String summary,
                                    String status, LocalDateTime expiresAt, String label) {
}
