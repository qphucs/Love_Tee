package com.lovetee.wallet.gateway;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.shop.StoreBankAccount;
import com.lovetee.wallet.bank.BankCatalog;
import com.lovetee.wallet.config.PaymentProperties;
import com.lovetee.wallet.entity.WalletTopup;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;

/**
 * SePay (app.payment.provider=sepay). Keys come from the environment (SEPAY_API_KEY, SEPAY_ACCOUNT_NUMBER), never from
 * the repository.
 *
 * Per the SePay webhook documentation (docs.sepay.vn/tich-hop-webhooks.html):
 * - authentication "API Key": header {@code Authorization: Apikey <key>};
 * - JSON body: id (SePay transaction id, same on every retry), gateway, transactionDate "yyyy-MM-dd HH:mm:ss"
 *   (Vietnam time), accountNumber, code, content, transferType "in" | "out", transferAmount (VND), referenceCode...;
 * - success = HTTP 200/201 with {"success": true}: ApiResponse already answers that shape.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class SepayPaymentGateway implements PaymentGateway {

    static final String SCHEME = "Apikey";
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    private final PaymentProperties properties;
    private final BankCatalog bankCatalog;
    private final ObjectMapper objectMapper;
    private final com.lovetee.shop.StoreSettingsService storeSettings;

    @Override
    public String provider() {
        return PaymentProperties.SEPAY;
    }

    /** Ready once SEPAY_API_KEY is set: without a key every webhook would be unauthenticated. */
    @Override
    public boolean isConfigured() {
        return apiKey() != null;
    }

    /** Transfer to the account linked with SePay; the QR is drawn by SePay (qr.sepay.vn). */
    @Override
    public TopupInstruction createTopupInstruction(WalletTopup topup, StoreBankAccount account) {
        return new TopupInstruction(account.bankCode(), account.bankName(), account.accountNumber(), account.accountHolder(),
                topup.getAmount(), topup.getTopupCode(),
                VietQrLinks.sepayImageUrl(bankCatalog, account, topup.getAmount(), topup.getTopupCode()), topup.getExpiresAt());
    }

    /** "Authorization: Apikey <key>", compared in constant time; the scheme word is case-insensitive. */
    @Override
    public boolean verifyWebhook(HttpHeaders headers, String rawBody) {
        String key = apiKey();
        String header = headers.getFirst(HttpHeaders.AUTHORIZATION);
        if (key == null || header == null) {
            return false;
        }
        String value = header.trim();
        if (value.length() <= SCHEME.length() || !value.regionMatches(true, 0, SCHEME, 0, SCHEME.length())
                || !Character.isWhitespace(value.charAt(SCHEME.length()))) {
            return false;
        }
        String given = value.substring(SCHEME.length()).trim();
        return MessageDigest.isEqual(key.getBytes(StandardCharsets.UTF_8), given.getBytes(StandardCharsets.UTF_8));
    }

    @Override
    public IncomingTransfer parseWebhook(String rawBody) {
        JsonNode body;
        try {
            body = objectMapper.readTree(rawBody == null ? "" : rawBody);
        } catch (Exception e) {
            throw new BadRequestException("Không đọc được nội dung webhook");
        }
        if (body == null || !body.isObject()) {
            throw new BadRequestException("Không đọc được nội dung webhook");
        }
        String type = body.path("transferType").asText("");
        if (!"in".equalsIgnoreCase(type)) {
            // only money coming in is a payment; the webhook should be set to "Tiền vào" on SePay
            throw new BadRequestException("Chỉ nhận giao dịch tiền vào");
        }
        String id = body.hasNonNull("id") ? body.get("id").asText().trim() : null;
        BigDecimal amount = body.hasNonNull("transferAmount") && body.get("transferAmount").isNumber()
                ? body.get("transferAmount").decimalValue() : null;
        if (id == null || id.isEmpty() || id.length() > 100 || amount == null || amount.signum() <= 0) {
            throw new BadRequestException("Webhook thiếu id hoặc số tiền");
        }
        String account = body.path("accountNumber").asText(null);
        String expected = expectedAccount();
        if (expected == null || account == null || !expected.equals(account.trim())) {
            log.warn("SePay transfer {} is for account {}, not the shop's", id, account);
            throw new BadRequestException("Giao dịch không thuộc tài khoản của cửa hàng");
        }
        return new IncomingTransfer(id, amount, body.path("content").asText(""), account, time(body.path("transactionDate").asText(null)));
    }

    private static LocalDateTime time(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return LocalDateTime.parse(value.trim(), TIME);
        } catch (Exception e) {
            return null; // the time is informative only: a format change must not lose the money
        }
    }

    String apiKey() {
        return blankToNull(properties.sepay().apiKey());
    }

    private String expectedAccount() {
        String configured = blankToNull(properties.sepay().accountNumber());
        return configured != null ? configured
                : storeSettings.receivingAccount().map(account -> blankToNull(account.accountNumber())).orElse(null);
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
