package com.lovetee.wallet.service;

import com.lovetee.common.exception.NotImplementedException;
import com.lovetee.common.exception.UnauthorizedException;
import com.lovetee.wallet.dto.WalletDtos.WebhookResult;
import com.lovetee.wallet.gateway.IncomingTransfer;
import com.lovetee.wallet.gateway.PaymentGateway;
import com.lovetee.wallet.gateway.PaymentGateways;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Service;

/**
 * POST /api/v1/payments/webhook/{provider}: the single entry of incoming transfers, for the real provider and for the
 * demo button alike. Order: provider known (404) → configured (501) → verifyWebhook (401, nothing recorded) → parse
 * (400) → TopupService.processIncoming in its own transaction. No transaction here, so a duplicate that loses the race
 * on the unique index is rolled back entirely and still answered 200 "duplicate".
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class PaymentWebhookService {

    private final PaymentGateways gateways;
    private final TopupService topupService;

    public WebhookResult handle(String provider, HttpHeaders headers, String rawBody) {
        PaymentGateway gateway = gateways.get(provider);
        if (!gateway.isConfigured()) {
            throw new NotImplementedException("Cổng thanh toán " + gateway.provider() + " chưa được cấu hình trên máy chủ này");
        }
        if (!gateway.verifyWebhook(headers, rawBody)) {
            log.warn("Webhook {} refused: invalid signature", gateway.provider());
            throw new UnauthorizedException("Webhook không hợp lệ");
        }
        IncomingTransfer transfer = gateway.parseWebhook(rawBody);
        try {
            return topupService.processIncoming(gateway.provider(), transfer);
        } catch (DataIntegrityViolationException e) {
            log.info("Webhook {} {} already processed by a parallel call", gateway.provider(), transfer.providerTransactionId());
            return topupService.duplicateOf(gateway.provider(), transfer.providerTransactionId());
        }
    }
}
