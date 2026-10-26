package com.lovetee.custom.dto.response;

import java.math.BigDecimal;

/** Result of POST / PUT /custom-requests. */
public record CustomRequestCreatedResponse(Long customRequestId, String requestCode, String status, BigDecimal estimatedFee) {
}
