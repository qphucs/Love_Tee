package com.lovetee.custom.dto.response;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/** Row of GET /admin/custom-fee-rules. */
public record FeeRuleResponse(Integer ruleId, String ruleKey, String ruleName, BigDecimal feeAmount, Boolean isActive,
                              LocalDateTime updatedAt) {
}
