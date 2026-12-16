package com.lovetee.wallet.service;

import com.lovetee.checkout.service.InvoiceTransferService;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.FieldErrorResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.MoneyFormat;
import com.lovetee.common.util.Paging;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.notification.entity.NotificationRefType;
import com.lovetee.notification.entity.NotificationType;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.pos.service.PosTransferService;
import com.lovetee.shop.StoreBankAccount;
import com.lovetee.shop.StoreSettingsService;
import com.lovetee.wallet.config.DemoMode;
import com.lovetee.wallet.config.PaymentProperties;
import com.lovetee.wallet.dto.WalletDtos.TopupView;
import com.lovetee.wallet.dto.WalletDtos.WebhookResult;
import com.lovetee.wallet.entity.PaymentWebhookEvent;
import com.lovetee.wallet.entity.WalletTopup;
import com.lovetee.wallet.entity.WalletTransactionType;
import com.lovetee.wallet.gateway.IncomingTransfer;
import com.lovetee.wallet.gateway.PaymentGateways;
import com.lovetee.wallet.repository.PaymentWebhookEventRepository;
import com.lovetee.wallet.repository.WalletTopupRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Top-up of Ví LoveTee by bank transfer. The customer opens an order (LTNAP000123, 30 minutes), transfers the exact
 * amount with the code as transfer text, and the payment provider's webhook reports the money. A transfer is processed
 * once per provider transaction id; the right amount credits the wallet exactly once, another amount puts the order in
 * "mismatch" (no credit, the shop checks), and money arriving after the 30 minutes is still credited but flagged late.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class TopupService {

    private static final Pattern CODE = Pattern.compile("LTNAP\\d{6}");

    private final WalletTopupRepository topupRepository;
    private final PaymentWebhookEventRepository eventRepository;
    private final WalletService walletService;
    private final PaymentGateways gateways;
    private final PaymentProperties properties;
    private final DemoMode demoMode;
    private final StoreSettingsService storeSettingsService;
    private final CustomerProfileRepository customerProfileRepository;
    private final NotificationService notificationService;
    private final PosTransferService posTransferService;
    private final InvoiceTransferService invoiceTransferService;
    private final Clock clock;

    // ---------------------------------------------------------------- customer

    public TopupView create(Long customerId, BigDecimal amount) {
        checkAmount(amount);
        StoreBankAccount account = storeSettingsService.receivingAccount()
                .orElseThrow(() -> new ConflictException("Shop chưa mở nạp tiền vào ví. Vui lòng quay lại sau."));
        walletService.lock(customerId); // one order at a time per customer: the limit below stays true
        LocalDateTime now = now();
        if (topupRepository.countByCustomerIdAndStatusAndExpiresAtAfter(customerId, WalletTopup.PENDING, now)
                >= WalletRules.MAX_PENDING_TOPUPS) {
            throw new ConflictException("Bạn đang có " + WalletRules.MAX_PENDING_TOPUPS
                    + " lệnh nạp chờ chuyển khoản. Hãy hoàn tất hoặc huỷ bớt trước khi tạo lệnh mới.");
        }
        WalletTopup topup = topupRepository.saveAndFlush(WalletTopup.builder()
                .customerId(customerId)
                .amount(amount)
                .status(WalletTopup.PENDING)
                .provider(gateways.active().provider())
                .expiresAt(now.plusMinutes(properties.topupExpiryMinutes()))
                .createdAt(now)
                .build());
        log.info("Customer {} opened top-up {} of {}", customerId, topup.getTopupCode(), amount);
        return view(topup, Optional.of(account), now);
    }

    @Transactional(readOnly = true)
    public PageResponse<TopupView> list(Long customerId, int page, int size) {
        Optional<StoreBankAccount> account = storeSettingsService.receivingAccount();
        LocalDateTime now = now();
        return PageResponse.from(topupRepository.findByCustomerId(customerId,
                        Paging.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt", "topupId"))),
                topup -> view(topup, account, now));
    }

    /** Polled every 5 seconds by the top-up screen; another customer's order answers 404. */
    @Transactional(readOnly = true)
    public TopupView get(Long customerId, Integer topupId) {
        return view(own(customerId, topupId), storeSettingsService.receivingAccount(), now());
    }

    /** The customer gives up a pending order (frees one of the 3 places); money arriving later is still credited. */
    public TopupView cancel(Long customerId, Integer topupId) {
        own(customerId, topupId);
        WalletTopup topup = topupRepository.findForUpdate(topupId).orElseThrow();
        if (!WalletTopup.PENDING.equals(topup.getStatus())) {
            throw new ConflictException("Lệnh nạp đang ở trạng thái \"" + WalletLabels.topup(topup.getStatus())
                    + "\", không huỷ được");
        }
        topup.setStatus(WalletTopup.CANCELLED);
        return view(topupRepository.save(topup), Optional.empty(), now());
    }

    /** Orders whose 30 minutes are over: pending → expired (TopupExpiryJob, every minute). */
    public int expireOverdue() {
        return topupRepository.expirePending(now());
    }

    // ---------------------------------------------------------------- webhook

    /**
     * One transfer reported by a provider (already verified). Recorded once in payment_webhook_events: a second call
     * with the same provider transaction id changes nothing and answers duplicate.
     */
    public WebhookResult processIncoming(String provider, IncomingTransfer transfer) {
        Optional<PaymentWebhookEvent> seen = eventRepository.findByProviderAndProviderTransactionId(provider,
                transfer.providerTransactionId());
        if (seen.isPresent()) {
            return duplicate(seen.get());
        }
        LocalDateTime now = now();
        // a QR transfer of the counter (LTQ000123) is the counter's, not a wallet top-up
        Optional<PosTransferService.Matched> counter = posTransferService.processIncoming(provider, transfer);
        if (counter.isPresent()) {
            eventRepository.saveAndFlush(PaymentWebhookEvent.builder()
                    .provider(provider)
                    .providerTransactionId(transfer.providerTransactionId())
                    .amount(transfer.amount())
                    .content(truncate(transfer.content(), 500))
                    .receivingAccount(truncate(transfer.receivingAccount(), 30))
                    .transactionTime(transfer.transactionTime())
                    .result(counter.get().result())
                    .posTransferId(counter.get().transferId())
                    .receivedAt(now)
                    .build());
            return new WebhookResult(counter.get().result(), false, counter.get().transferCode());
        }
        // a transfer naming an online order (INV202612060001) pays that order
        Optional<InvoiceTransferService.Matched> order = invoiceTransferService.processIncoming(provider, transfer);
        if (order.isPresent()) {
            eventRepository.saveAndFlush(PaymentWebhookEvent.builder()
                    .provider(provider)
                    .providerTransactionId(transfer.providerTransactionId())
                    .amount(transfer.amount())
                    .content(truncate(transfer.content(), 500))
                    .receivingAccount(truncate(transfer.receivingAccount(), 30))
                    .transactionTime(transfer.transactionTime())
                    .result(order.get().result())
                    .invoiceId(order.get().invoiceId())
                    .receivedAt(now)
                    .build());
            return new WebhookResult(order.get().result(), false, order.get().invoiceCode());
        }
        Optional<WalletTopup> found = codeIn(transfer.content()).flatMap(topupRepository::findByCodeForUpdate);
        String result;
        if (found.isEmpty()) {
            result = PaymentWebhookEvent.UNMATCHED;
        } else if (WalletTopup.COMPLETED.equals(found.get().getStatus()) || WalletTopup.MISMATCH.equals(found.get().getStatus())) {
            result = PaymentWebhookEvent.UNMATCHED; // a second transfer for an order already settled: the shop checks it
        } else if (found.get().getAmount().compareTo(transfer.amount()) != 0) {
            result = PaymentWebhookEvent.MISMATCH;
        } else {
            WalletTopup topup = found.get();
            boolean late = !WalletTopup.PENDING.equals(topup.getStatus()) || !now.isBefore(topup.getExpiresAt());
            result = late ? PaymentWebhookEvent.LATE : PaymentWebhookEvent.MATCHED;
        }
        // the unique (provider, transaction id) fails here when the same transfer is being processed in parallel:
        // the whole transaction rolls back and PaymentWebhookService answers duplicate
        eventRepository.saveAndFlush(PaymentWebhookEvent.builder()
                .provider(provider)
                .providerTransactionId(transfer.providerTransactionId())
                .amount(transfer.amount())
                .content(truncate(transfer.content(), 500))
                .receivingAccount(truncate(transfer.receivingAccount(), 30))
                .transactionTime(transfer.transactionTime())
                .result(result)
                .topupId(found.map(WalletTopup::getTopupId).orElse(null))
                .receivedAt(now)
                .build());

        if (found.isPresent()) {
            WalletTopup topup = found.get();
            switch (result) {
                case PaymentWebhookEvent.MATCHED, PaymentWebhookEvent.LATE -> complete(topup, provider, transfer, now,
                        PaymentWebhookEvent.LATE.equals(result));
                case PaymentWebhookEvent.MISMATCH -> mismatch(topup, provider, transfer);
                default -> log.warn("Transfer {} {} names settled top-up {}", provider, transfer.providerTransactionId(),
                        topup.getTopupCode());
            }
        } else {
            log.warn("Transfer {} {} of {} matches no top-up", provider, transfer.providerTransactionId(), transfer.amount());
        }
        return new WebhookResult(result, false, found.map(WalletTopup::getTopupCode).orElse(null));
    }

    @Transactional(readOnly = true)
    public WebhookResult duplicateOf(String provider, String providerTransactionId) {
        return eventRepository.findByProviderAndProviderTransactionId(provider, providerTransactionId)
                .map(this::duplicate)
                .orElse(new WebhookResult(PaymentWebhookEvent.UNMATCHED, true, null));
    }

    private WebhookResult duplicate(PaymentWebhookEvent event) {
        String code = event.getTopupId() == null ? null
                : topupRepository.findById(event.getTopupId()).map(WalletTopup::getTopupCode).orElse(null);
        return new WebhookResult(event.getResult(), true, code);
    }

    private void complete(WalletTopup topup, String provider, IncomingTransfer transfer, LocalDateTime now, boolean late) {
        topup.setStatus(WalletTopup.COMPLETED);
        topup.setProvider(provider);
        topup.setProviderTransactionId(transfer.providerTransactionId());
        topup.setReceivedAmount(transfer.amount());
        topup.setLatePayment(late);
        topup.setCompletedAt(now);
        topupRepository.save(topup);
        walletService.credit(topup.getCustomerId(), new WalletService.Entry(WalletTransactionType.TOPUP, topup.getAmount(),
                topup.getTopupId(), "Nạp tiền " + topup.getTopupCode() + (late ? " (chuyển sau hạn)" : ""), null));
        notifyCustomer(topup, "Đã nạp " + MoneyFormat.vnd(topup.getAmount()) + " vào Ví LoveTee",
                "Lệnh nạp " + topup.getTopupCode() + " đã được cộng vào ví.");
        log.info("Top-up {} credited ({}{})", topup.getTopupCode(), transfer.amount(), late ? ", late" : "");
    }

    private void mismatch(WalletTopup topup, String provider, IncomingTransfer transfer) {
        topup.setStatus(WalletTopup.MISMATCH);
        topup.setProvider(provider);
        topup.setProviderTransactionId(transfer.providerTransactionId());
        topup.setReceivedAmount(transfer.amount());
        topupRepository.save(topup);
        notifyCustomer(topup, "Lệnh nạp " + topup.getTopupCode() + " cần shop kiểm tra",
                "Shop nhận được " + MoneyFormat.vnd(transfer.amount()) + ", khác số tiền của lệnh nạp ("
                        + MoneyFormat.vnd(topup.getAmount()) + "). Ví chưa được cộng; shop sẽ liên hệ để xử lý.");
        log.warn("Top-up {} mismatch: expected {}, received {}", topup.getTopupCode(), topup.getAmount(), transfer.amount());
    }

    private void notifyCustomer(WalletTopup topup, String title, String content) {
        customerProfileRepository.findById(topup.getCustomerId()).ifPresent(profile -> notificationService.notify(
                profile.getAccountId(), NotificationType.WALLET, title, content, NotificationRefType.WALLET_TOPUP,
                topup.getTopupId().longValue()));
    }

    /** The first LTNAP000123 of a transfer text; banks may add spaces, dashes or change the case. */
    static Optional<String> codeIn(String content) {
        if (content == null) {
            return Optional.empty();
        }
        Matcher matcher = CODE.matcher(content.toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]", ""));
        return matcher.find() ? Optional.of(matcher.group()) : Optional.empty();
    }

    // ---------------------------------------------------------------- helpers

    private WalletTopup own(Long customerId, Integer topupId) {
        return topupRepository.findByTopupIdAndCustomerId(topupId, customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy lệnh nạp #" + topupId));
    }

    private static void checkAmount(BigDecimal amount) {
        String problem = null;
        if (amount == null || amount.compareTo(WalletRules.TOPUP_MIN) < 0 || amount.compareTo(WalletRules.TOPUP_MAX) > 0) {
            problem = "Số tiền nạp từ " + MoneyFormat.vnd(WalletRules.TOPUP_MIN) + " đến " + MoneyFormat.vnd(WalletRules.TOPUP_MAX);
        } else if (!WalletRules.isMultipleOfStep(amount)) {
            problem = "Số tiền nạp là bội số của 1.000 ₫";
        }
        if (problem != null) {
            throw new BadRequestException(problem, List.of(new FieldErrorResponse("amount", problem)));
        }
    }

    /** Status as the customer sees it: a pending order past its 30 minutes is already expired. */
    TopupView view(WalletTopup topup, Optional<StoreBankAccount> account, LocalDateTime now) {
        String status = topup.getStatus();
        if (WalletTopup.PENDING.equals(status) && !now.isBefore(topup.getExpiresAt())) {
            status = WalletTopup.EXPIRED;
        }
        boolean waiting = WalletTopup.PENDING.equals(status);
        return new TopupView(topup.getTopupId(), topup.getTopupCode(), topup.getAmount(), status, WalletLabels.topup(status),
                topup.getReceivedAmount(), Boolean.TRUE.equals(topup.getLatePayment()), topup.getExpiresAt(),
                topup.getCompletedAt(), topup.getCreatedAt(),
                waiting && account.isPresent() ? gateways.active().createTopupInstruction(topup, account.get()) : null,
                waiting && demoMode.topupSimulationAllowed());
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
    }

    private static String truncate(String value, int max) {
        return value == null || value.length() <= max ? value : value.substring(0, max);
    }
}
