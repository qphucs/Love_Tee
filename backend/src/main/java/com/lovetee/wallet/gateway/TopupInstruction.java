package com.lovetee.wallet.gateway;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/** Transfer details shown to the customer; content must be typed exactly (it is how the money is matched). */
public record TopupInstruction(String bankCode, String bankName, String accountNumber, String accountHolder,
                               BigDecimal amount, String content, String qrImageUrl, LocalDateTime expiresAt) {
}
