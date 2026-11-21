package com.lovetee.wallet.gateway;

import com.lovetee.shop.StoreBankAccount;
import com.lovetee.wallet.entity.WalletTopup;
import org.springframework.http.HttpHeaders;

/**
 * A payment provider that watches the shop's bank account and reports incoming transfers by webhook. The wallet logic
 * (matching the code, crediting once, mismatch, late payment) never depends on the provider: switching from the demo
 * to SePay only means another implementation of this interface.
 */
public interface PaymentGateway {

    /** "demo" | "sepay": the {provider} of POST /api/v1/payments/webhook/{provider}. */
    String provider();

    /** Keys present; a gateway that is not configured answers its webhook with 501. */
    boolean isConfigured();

    /** What the customer transfers: receiving account, exact amount, transfer text = top-up code, QR. */
    TopupInstruction createTopupInstruction(WalletTopup topup, StoreBankAccount account);

    /** Authenticity of a webhook call (signature, API key...). false → 401, nothing is read or recorded. */
    boolean verifyWebhook(HttpHeaders headers, String rawBody);

    /** The transfer of a verified webhook call (400 when the body cannot be read). */
    IncomingTransfer parseWebhook(String rawBody);
}
