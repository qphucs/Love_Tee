package com.lovetee.pos.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.shop.StoreSettingsService;
import com.lovetee.wallet.config.DemoMode;
import com.lovetee.wallet.config.PaymentProperties;
import com.lovetee.wallet.gateway.DemoPaymentGateway;
import com.lovetee.wallet.service.PaymentWebhookService;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/**
 * "Giả lập khách đã chuyển khoản" at the counter (demo, never in prod): the signed webhook body the demo provider would
 * send for the QR on screen, handed to the SAME PaymentWebhookService as a real bank notification, so verification,
 * idempotency and matching run exactly like production.
 */
@Service
@Profile("!prod")
@RequiredArgsConstructor
public class PosTransferSimulator {

    private final DemoMode demoMode;
    private final DemoPaymentGateway demoGateway;
    private final PaymentWebhookService webhookService;
    private final PosTransferService transferService;
    private final StoreSettingsService storeSettingsService;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    public PosTransferService.TransferView simulatePaid(Integer transferId) {
        if (!demoMode.topupSimulationAllowed()) {
            throw new ResourceNotFoundException("Không có chức năng giả lập thanh toán");
        }
        PosTransferService.TransferView transfer = transferService.get(transferId);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("id", "DEMO-" + UUID.randomUUID());
        body.put("amount", transfer.amount());
        body.put("content", transfer.transferCode() + " thanh toan LoveTee");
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
        return transferService.get(transferId);
    }
}
