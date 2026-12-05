package com.lovetee.checkout.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lovetee.checkout.dto.InvoiceDetailResponse;
import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.repository.InvoiceRepository;
import com.lovetee.common.exception.ConflictException;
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
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/**
 * "Giả lập đã chuyển khoản" for an online order (demo provider only, never in prod): the signed webhook the bank would
 * send for the customer's own order, through the SAME PaymentWebhookService as a real SePay call.
 */
@Service
@Profile("!prod")
@RequiredArgsConstructor
public class DemoInvoiceTransferSimulator {

    private final DemoMode demoMode;
    private final DemoPaymentGateway demoGateway;
    private final PaymentWebhookService webhookService;
    private final InvoiceRepository invoiceRepository;
    private final InvoiceService invoiceService;
    private final StoreSettingsService storeSettingsService;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    /** Transactional: reading the invoice's payment lines (lazy collection) needs an open session. */
    @Transactional
    public InvoiceDetailResponse simulatePaid(Long customerId, Long invoiceId) {
        if (!demoMode.topupSimulationAllowed()) {
            throw new ResourceNotFoundException("Không có chức năng giả lập thanh toán");
        }
        Invoice invoice = invoiceRepository.findByInvoiceIdAndCustomerId(invoiceId, customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn hàng #" + invoiceId));
        BigDecimal amount = InvoiceWalletPayments.awaitedTransfer(invoice);
        if (amount.signum() <= 0) {
            throw new ConflictException("Đơn này không chờ chuyển khoản");
        }
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("id", "DEMO-" + UUID.randomUUID());
        body.put("amount", amount);
        body.put("content", invoice.getInvoiceCode() + " thanh toan don LoveTee");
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
        return invoiceService.getMyInvoice(customerId, invoiceId);
    }
}
