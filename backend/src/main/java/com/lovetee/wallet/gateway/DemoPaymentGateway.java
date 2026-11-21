package com.lovetee.wallet.gateway;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.shop.StoreBankAccount;
import com.lovetee.wallet.bank.BankCatalog;
import com.lovetee.wallet.config.PaymentProperties;
import com.lovetee.wallet.entity.WalletTopup;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.util.HexFormat;

/**
 * Demo provider (app.payment.provider=demo): no bank is watched. A webhook is a JSON body
 * {"id", "amount", "content", "accountNumber", "transactionTime"} signed with HMAC-SHA256 of the raw body under
 * app.payment.demo.webhook-secret, hex in the header X-LoveTee-Signature. The "Giả lập đã chuyển khoản" button signs
 * such a body and sends it through the same webhook handler as a real provider.
 */
@Component
@RequiredArgsConstructor
public class DemoPaymentGateway implements PaymentGateway {

    public static final String SIGNATURE_HEADER = "X-LoveTee-Signature";

    private final PaymentProperties properties;
    private final BankCatalog bankCatalog;
    private final ObjectMapper objectMapper;

    @Override
    public String provider() {
        return PaymentProperties.DEMO;
    }

    @Override
    public boolean isConfigured() {
        return secret() != null;
    }

    @Override
    public TopupInstruction createTopupInstruction(WalletTopup topup, StoreBankAccount account) {
        return new TopupInstruction(account.bankCode(), account.bankName(), account.accountNumber(), account.accountHolder(),
                topup.getAmount(), topup.getTopupCode(),
                VietQrLinks.imageUrl(bankCatalog, account, topup.getAmount(), topup.getTopupCode()), topup.getExpiresAt());
    }

    @Override
    public boolean verifyWebhook(HttpHeaders headers, String rawBody) {
        String given = headers.getFirst(SIGNATURE_HEADER);
        if (secret() == null || given == null || rawBody == null) {
            return false;
        }
        return MessageDigest.isEqual(sign(rawBody).getBytes(StandardCharsets.US_ASCII),
                given.trim().toLowerCase(java.util.Locale.ROOT).getBytes(StandardCharsets.US_ASCII));
    }

    @Override
    public IncomingTransfer parseWebhook(String rawBody) {
        try {
            JsonNode body = objectMapper.readTree(rawBody);
            String id = body.path("id").asText(null);
            BigDecimal amount = body.hasNonNull("amount") ? body.get("amount").decimalValue() : null;
            if (id == null || id.isBlank() || id.length() > 100 || amount == null || amount.signum() <= 0) {
                throw new BadRequestException("Webhook thiếu id hoặc số tiền");
            }
            String time = body.path("transactionTime").asText(null);
            return new IncomingTransfer(id.trim(), amount, body.path("content").asText(""),
                    body.path("accountNumber").asText(null), time == null ? null : LocalDateTime.parse(time));
        } catch (BadRequestException e) {
            throw e;
        } catch (Exception e) {
            throw new BadRequestException("Không đọc được nội dung webhook");
        }
    }

    /** Hex HMAC-SHA256 of the body under the demo secret. */
    public String sign(String rawBody) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret().getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(rawBody.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("HMAC-SHA256 unavailable", e);
        }
    }

    private String secret() {
        String secret = properties.demo().webhookSecret();
        return secret == null || secret.isBlank() ? null : secret;
    }
}
