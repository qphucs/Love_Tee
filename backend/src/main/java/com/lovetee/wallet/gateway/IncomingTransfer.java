package com.lovetee.wallet.gateway;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * A transfer received on the shop's account, as reported by a provider.
 * providerTransactionId is the provider's own id: the same id twice is the same money (recorded and credited once).
 */
public record IncomingTransfer(String providerTransactionId, BigDecimal amount, String content, String receivingAccount,
                               LocalDateTime transactionTime) {
}
