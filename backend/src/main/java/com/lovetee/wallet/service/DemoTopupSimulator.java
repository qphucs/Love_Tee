package com.lovetee.wallet.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.shop.StoreSettingsService;
import com.lovetee.wallet.config.DemoMode;
import com.lovetee.wallet.config.PaymentProperties;
import com.lovetee.wallet.dto.WalletDtos.TopupView;
import com.lovetee.wallet.gateway.DemoPaymentGateway;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/**
 * "Giả lập đã chuyển khoản" (demo, never in prod): builds the webhook body the demo provider would send for the
 * customer's own order, signs it, and hands it to the SAME PaymentWebhookService as a real call — verification,
 * idempotency, matching and crediting are exactly the production path.
 */
@Service
@Profile("!prod")
@RequiredArgsConstructor
public class DemoTopupSimulator {

    private final DemoMode demoMode;
    private final DemoPaymentGateway demoGateway;
    private final PaymentWebhookService webhookService;
    private final TopupService topupService;
    private final StoreSettingsService storeSettingsService;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    /** amount null = exactly the order amount (another amount gives a mismatch). */
    public TopupView simulatePaid(Long customerId, Integer topupId, BigDecimal amount) {
        if (!demoMode.topupSimulationAllowed()) {
            throw new ResourceNotFoundException("Không có chức năng giả lập thanh toán");
        }
        TopupView topup = topupService.get(customerId, topupId); // 404 for another customer's order
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("id", "DEMO-" + UUID.randomUUID());
        body.put("amount", amount == null ? topup.amount() : amount);
        body.put("content", topup.topupCode() + " nap vi LoveTee");
        body.put("accountNumber", storeSettingsService.receivingAccount().map(account -> account.accountNumber()).orElse(null));
        body.put("transactionTime", LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS).toString());
        String raw;
        try {
            raw = objectMapper.writeValueAsString(body);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
        HttpHeaders headers = new HttpHeaders();
        headers.set(DemoPaymentGateway.SIGNATURE_HEADER, demoGateway.sign(raw));
        webhookService.handle(PaymentProperties.DEMO, headers, raw);
        return topupService.get(customerId, topupId);
    }
}
