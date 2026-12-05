package com.lovetee.wallet.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * app.payment.*: which payment provider reports incoming transfers (top-ups of Ví LoveTee).
 * provider = demo (default; a signed fake webhook, "Giả lập đã chuyển khoản" button outside prod) or sepay (webhook with
 * "Authorization: Apikey ...", keys from environment variables only).
 */
@ConfigurationProperties(prefix = "app.payment")
public record PaymentProperties(String provider, Integer topupExpiryMinutes, Demo demo, Sepay sepay) {

    public static final String DEMO = "demo";
    public static final String SEPAY = "sepay";

    public PaymentProperties {
        provider = provider == null || provider.isBlank() ? DEMO : provider.trim().toLowerCase(java.util.Locale.ROOT);
        topupExpiryMinutes = topupExpiryMinutes == null || topupExpiryMinutes <= 0 ? 30 : topupExpiryMinutes;
        demo = demo == null ? new Demo(null) : demo;
        sepay = sepay == null ? new Sepay(null, null) : sepay;
    }

    /** webhookSecret: HMAC-SHA256 key of the demo webhook (header X-LoveTee-Signature). Empty = every call refused. */
    public record Demo(String webhookSecret) {
    }

    /** From SEPAY_* environment variables; never committed. */
    public record Sepay(String apiKey, String accountNumber) {
    }

    public boolean isDemo() {
        return DEMO.equals(provider);
    }
}
