package com.lovetee.checkout.dto;

import java.math.BigDecimal;

/**
 * How to pay an online order awaiting its bank transfer: the shop account, the exact amount, the transfer text (the
 * invoice code, which the payment webhook matches) and a SePay QR filling all of it in. canSimulate: the demo
 * "Giả lập đã chuyển khoản" button is available (never in prod).
 */
public record TransferInstruction(String bankName, String accountNumber, String accountHolder, BigDecimal amount,
                                  String content, String qrImageUrl, boolean canSimulate) {
}
