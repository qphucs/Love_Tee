package com.lovetee.wallet.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.NotImplementedException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.exception.UnauthorizedException;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.shop.StoreBankAccount;
import com.lovetee.shop.StoreSettingsService;
import com.lovetee.wallet.bank.BankCatalog;
import com.lovetee.wallet.config.DemoMode;
import com.lovetee.wallet.config.PaymentProperties;
import com.lovetee.wallet.dto.WalletDtos.TopupView;
import com.lovetee.wallet.dto.WalletDtos.WebhookResult;
import com.lovetee.wallet.entity.PaymentWebhookEvent;
import com.lovetee.wallet.entity.WalletTopup;
import com.lovetee.wallet.gateway.DemoPaymentGateway;
import com.lovetee.wallet.gateway.PaymentGateways;
import com.lovetee.wallet.gateway.SepayPaymentGateway;
import com.lovetee.wallet.repository.PaymentWebhookEventRepository;
import com.lovetee.wallet.repository.WalletTopupRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.mock.env.MockEnvironment;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * Top-up by transfer through the webhook: credited exactly once, a replayed webhook credits nothing, another amount
 * is a mismatch, money after the deadline is credited but flagged, a wrong signature is refused before anything.
 */
class TopupServiceTest {

    private static final StoreBankAccount SHOP = new StoreBankAccount("VCB", "Vietcombank", "0123456789", "LOVETEE SHOP");
    private static final String SECRET = "test-secret";
    private static final String SEPAY_KEY = "test-sepay-key";

    private MutableClock clock;
    private InMemoryWallet wallet;
    private final Map<Integer, WalletTopup> topups = new LinkedHashMap<>();
    private final List<PaymentWebhookEvent> events = new ArrayList<>();
    private StoreSettingsService storeSettings;
    private DemoPaymentGateway demoGateway;
    private TopupService service;
    private PaymentWebhookService webhook;

    @BeforeEach
    void setUp() {
        clock = new MutableClock(InMemoryWallet.NOW, InMemoryWallet.VN);
        wallet = new InMemoryWallet(clock).open(1L, 0).open(2L, 0);
        PaymentProperties properties = new PaymentProperties("demo", 30, new PaymentProperties.Demo(SECRET),
                new PaymentProperties.Sepay(SEPAY_KEY, SHOP.accountNumber()));
        BankCatalog catalog = new BankCatalog(new ObjectMapper());
        demoGateway = new DemoPaymentGateway(properties, catalog, new ObjectMapper());
        PaymentGateways gateways = new PaymentGateways(List.of(demoGateway,
                new SepayPaymentGateway(properties, catalog, new ObjectMapper(), mock(com.lovetee.shop.StoreSettingsService.class))), properties);
        storeSettings = mock(StoreSettingsService.class);
        when(storeSettings.receivingAccount()).thenReturn(Optional.of(SHOP));
        CustomerProfileRepository customers = mock(CustomerProfileRepository.class);
        when(customers.findById(anyLong())).thenAnswer(call -> Optional.of(CustomerProfile.builder()
                .customerId(call.getArgument(0)).accountId(((Long) call.getArgument(0)).intValue() + 100).build()));
        service = new TopupService(topupRepository(), eventRepository(), wallet.service, gateways, properties,
                new DemoMode(properties, new MockEnvironment()), storeSettings, customers, mock(NotificationService.class),
                mock(com.lovetee.pos.service.PosTransferService.class),
                mock(com.lovetee.checkout.service.InvoiceTransferService.class), clock);
        webhook = new PaymentWebhookService(gateways, service);
    }

    private WalletTopupRepository topupRepository() {
        WalletTopupRepository repository = mock(WalletTopupRepository.class);
        AtomicInteger ids = new AtomicInteger();
        when(repository.saveAndFlush(any(WalletTopup.class))).thenAnswer(call -> {
            WalletTopup topup = call.getArgument(0);
            if (topup.getTopupId() == null) {
                topup.setTopupId(ids.incrementAndGet());
                topup.setTopupCode(String.format("LTNAP%06d", topup.getTopupId()));
            }
            topups.put(topup.getTopupId(), topup);
            return topup;
        });
        when(repository.save(any(WalletTopup.class))).thenAnswer(call -> call.getArgument(0));
        when(repository.findByTopupIdAndCustomerId(anyInt(), anyLong())).thenAnswer(call -> Optional.ofNullable(
                topups.get((Integer) call.getArgument(0))).filter(t -> t.getCustomerId().equals(call.getArgument(1))));
        when(repository.findForUpdate(anyInt())).thenAnswer(call -> Optional.ofNullable(topups.get((Integer) call.getArgument(0))));
        when(repository.findById(anyInt())).thenAnswer(call -> Optional.ofNullable(topups.get((Integer) call.getArgument(0))));
        when(repository.findByCodeForUpdate(anyString())).thenAnswer(call -> topups.values().stream()
                .filter(t -> t.getTopupCode().equals(call.getArgument(0))).findFirst());
        when(repository.countByCustomerIdAndStatusAndExpiresAtAfter(anyLong(), anyString(), any())).thenAnswer(call ->
                topups.values().stream().filter(t -> t.getCustomerId().equals(call.getArgument(0))
                        && t.getStatus().equals(call.getArgument(1))
                        && t.getExpiresAt().isAfter(call.getArgument(2))).count());
        return repository;
    }

    private PaymentWebhookEventRepository eventRepository() {
        PaymentWebhookEventRepository repository = mock(PaymentWebhookEventRepository.class);
        when(repository.findByProviderAndProviderTransactionId(anyString(), anyString())).thenAnswer(call -> events.stream()
                .filter(e -> e.getProvider().equals(call.getArgument(0)) && e.getProviderTransactionId().equals(call.getArgument(1)))
                .findFirst());
        when(repository.saveAndFlush(any(PaymentWebhookEvent.class))).thenAnswer(call -> {
            PaymentWebhookEvent event = call.getArgument(0);
            if (events.stream().anyMatch(e -> e.getProviderTransactionId().equals(event.getProviderTransactionId()))) {
                throw new DataIntegrityViolationException("UX_payment_webhook_events_transaction");
            }
            events.add(event);
            return event;
        });
        return repository;
    }

    /** A webhook call exactly as the demo provider sends it (signed raw body). */
    private WebhookResult transfer(String id, long amount, String content) {
        String body = "{\"id\":\"" + id + "\",\"amount\":" + amount + ",\"content\":\"" + content
                + "\",\"accountNumber\":\"0123456789\",\"transactionTime\":\"2026-10-21T10:05:00\"}";
        HttpHeaders headers = new HttpHeaders();
        headers.set(DemoPaymentGateway.SIGNATURE_HEADER, demoGateway.sign(body));
        return webhook.handle("demo", headers, body);
    }

    @Test
    void anOrderGivesTheTransferInstructionWithTheCodeAndExpiresIn30Minutes() {
        TopupView topup = service.create(1L, BigDecimal.valueOf(200_000));

        assertThat(topup.topupCode()).isEqualTo("LTNAP000001");
        assertThat(topup.status()).isEqualTo("pending");
        assertThat(topup.expiresAt()).isEqualTo(InMemoryWallet.NOW.plusMinutes(30));
        assertThat(topup.instruction().accountNumber()).isEqualTo("0123456789");
        assertThat(topup.instruction().content()).isEqualTo("LTNAP000001");
        assertThat(topup.instruction().amount()).isEqualByComparingTo("200000");
        assertThat(topup.instruction().qrImageUrl()).contains("970436-0123456789").contains("amount=200000").contains("LTNAP000001");
        assertThat(topup.canSimulate()).isTrue();
    }

    @Test
    void amountLimitsAndAtMostThreePendingOrders() {
        assertThatThrownBy(() -> service.create(1L, BigDecimal.valueOf(9_000))).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> service.create(1L, BigDecimal.valueOf(50_001_000))).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> service.create(1L, BigDecimal.valueOf(10_500))).isInstanceOf(BadRequestException.class)
                .hasMessageContaining("bội số");
        for (int i = 0; i < 3; i++) {
            service.create(1L, BigDecimal.valueOf(10_000));
        }
        assertThatThrownBy(() -> service.create(1L, BigDecimal.valueOf(10_000))).isInstanceOf(ConflictException.class);
        service.create(2L, BigDecimal.valueOf(10_000)); // another customer is not affected
    }

    @Test
    void topupsAreClosedUntilTheShopSetsItsReceivingAccount() {
        when(storeSettings.receivingAccount()).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.create(1L, BigDecimal.valueOf(100_000))).isInstanceOf(ConflictException.class)
                .hasMessageContaining("chưa mở nạp");
    }

    @Test
    void theRightTransferCreditsTheWalletExactlyOnceAndAReplayCreditsNothing() {
        TopupView topup = service.create(1L, BigDecimal.valueOf(200_000));

        WebhookResult first = transfer("FT001", 200_000, "ck " + topup.topupCode().toLowerCase() + " nap vi");
        WebhookResult replay = transfer("FT001", 200_000, topup.topupCode());

        assertThat(first.result()).isEqualTo("matched");
        assertThat(first.duplicate()).isFalse();
        assertThat(replay.duplicate()).isTrue();
        assertThat(replay.topupCode()).isEqualTo(topup.topupCode());
        assertThat(wallet.balance(1L)).isEqualByComparingTo("200000");
        assertThat(wallet.count("topup")).isEqualTo(1);
        assertThat(service.get(1L, topup.topupId()).status()).isEqualTo("completed");
        assertThat(wallet.invariantViolations()).isEmpty();

        // a second, different transfer naming an order already credited is not credited again
        assertThat(transfer("FT002", 200_000, topup.topupCode()).result()).isEqualTo("unmatched");
        assertThat(wallet.balance(1L)).isEqualByComparingTo("200000");
    }

    @Test
    void anotherAmountIsAMismatchAndCreditsNothing() {
        TopupView topup = service.create(1L, BigDecimal.valueOf(200_000));

        assertThat(transfer("FT010", 150_000, topup.topupCode()).result()).isEqualTo("mismatch");

        TopupView after = service.get(1L, topup.topupId());
        assertThat(after.status()).isEqualTo("mismatch");
        assertThat(after.receivedAmount()).isEqualByComparingTo("150000");
        assertThat(after.instruction()).isNull();
        assertThat(wallet.balance(1L)).isEqualByComparingTo("0");
        assertThat(wallet.count("topup")).isZero();
    }

    @Test
    void anExpiredOrderIsStillCreditedWhenTheMoneyComesButFlaggedLate() {
        TopupView topup = service.create(1L, BigDecimal.valueOf(100_000));
        clock.advance(Duration.ofMinutes(31));
        assertThat(service.get(1L, topup.topupId()).status()).isEqualTo("expired"); // even before the job runs

        assertThat(transfer("FT020", 100_000, topup.topupCode()).result()).isEqualTo("late");

        TopupView after = service.get(1L, topup.topupId());
        assertThat(after.status()).isEqualTo("completed");
        assertThat(after.latePayment()).isTrue();
        assertThat(wallet.balance(1L)).isEqualByComparingTo("100000");
    }

    @Test
    void aTransferWithoutAKnownCodeIsRecordedUnmatched() {
        assertThat(transfer("FT030", 100_000, "chuyen tien").result()).isEqualTo("unmatched");
        assertThat(events).hasSize(1);
        assertThat(wallet.count("topup")).isZero();
    }

    @Test
    void aWrongSignatureIsRefusedBeforeAnythingIsRecorded() {
        TopupView topup = service.create(1L, BigDecimal.valueOf(100_000));
        String body = "{\"id\":\"FT040\",\"amount\":100000,\"content\":\"" + topup.topupCode() + "\"}";
        HttpHeaders forged = new HttpHeaders();
        forged.set(DemoPaymentGateway.SIGNATURE_HEADER, "00" + demoGateway.sign(body).substring(2));

        assertThatThrownBy(() -> webhook.handle("demo", forged, body)).isInstanceOf(UnauthorizedException.class);
        assertThatThrownBy(() -> webhook.handle("demo", new HttpHeaders(), body)).isInstanceOf(UnauthorizedException.class);
        assertThat(events).isEmpty();
        assertThat(wallet.balance(1L)).isEqualByComparingTo("0");
    }

    @Test
    void aSepayTransferWithTheApiKeyCreditsTheWalletOnceAndARetryCreditsNothing() {
        TopupView topup = service.create(1L, BigDecimal.valueOf(150_000));
        String body = sepayBody(92704, "in", 150_000, "MBVCB.123 " + topup.topupCode() + " chuyen tien");
        HttpHeaders headers = new HttpHeaders();
        headers.set(HttpHeaders.AUTHORIZATION, "Apikey " + SEPAY_KEY);

        WebhookResult first = webhook.handle("sepay", headers, body);
        WebhookResult retry = webhook.handle("sepay", headers, body);

        assertThat(first.result()).isEqualTo("matched");
        assertThat(retry.duplicate()).isTrue();
        assertThat(wallet.balance(1L)).isEqualByComparingTo("150000");
        assertThat(events).singleElement().satisfies(event -> {
            assertThat(event.getProvider()).isEqualTo("sepay");
            assertThat(event.getProviderTransactionId()).isEqualTo("92704");
            assertThat(event.getTransactionTime()).isEqualTo(LocalDateTime.of(2026, 12, 6, 11, 8, 33));
        });
    }

    @Test
    void aSepayCallWithoutTheRightApiKeyIsRefusedBeforeAnythingIsRecorded() {
        TopupView topup = service.create(1L, BigDecimal.valueOf(100_000));
        String body = sepayBody(1, "in", 100_000, topup.topupCode());
        for (String auth : new String[] {null, "Apikey wrong-key", "Bearer " + SEPAY_KEY, SEPAY_KEY, "Apikey"}) {
            HttpHeaders headers = new HttpHeaders();
            if (auth != null) {
                headers.set(HttpHeaders.AUTHORIZATION, auth);
            }
            assertThatThrownBy(() -> webhook.handle("sepay", headers, body)).isInstanceOf(UnauthorizedException.class);
        }
        assertThat(events).isEmpty();
        assertThat(wallet.balance(1L)).isEqualByComparingTo("0");
    }

    @Test
    void sepayRefusesMoneyGoingOutOrToAnotherAccount() {
        TopupView topup = service.create(1L, BigDecimal.valueOf(100_000));
        HttpHeaders headers = new HttpHeaders();
        headers.set(HttpHeaders.AUTHORIZATION, "apikey " + SEPAY_KEY);

        assertThatThrownBy(() -> webhook.handle("sepay", headers, sepayBody(2, "out", 100_000, topup.topupCode())))
                .isInstanceOf(BadRequestException.class);
        String otherAccount = sepayBody(3, "in", 100_000, topup.topupCode()).replace(SHOP.accountNumber(), "999999999");
        assertThatThrownBy(() -> webhook.handle("sepay", headers, otherAccount)).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> webhook.handle("sepay", headers, "not json")).isInstanceOf(BadRequestException.class);
        assertThat(events).isEmpty();
        assertThat(wallet.balance(1L)).isEqualByComparingTo("0");
    }

    @Test
    void sepayWithoutAnApiKeyAnswers501AndUnknownProvidersAre404() {
        PaymentProperties noKey = new PaymentProperties("sepay", 30, null, null);
        BankCatalog catalog = new BankCatalog(new ObjectMapper());
        PaymentWebhookService unconfigured = new PaymentWebhookService(new PaymentGateways(List.of(
                new DemoPaymentGateway(noKey, catalog, new ObjectMapper()),
                new SepayPaymentGateway(noKey, catalog, new ObjectMapper(), mock(com.lovetee.shop.StoreSettingsService.class))), noKey), service);

        assertThatThrownBy(() -> unconfigured.handle("sepay", new HttpHeaders(), "{}")).isInstanceOf(NotImplementedException.class);
        assertThatThrownBy(() -> webhook.handle("paypal", new HttpHeaders(), "{}")).isInstanceOf(ResourceNotFoundException.class);
    }

    /** The JSON SePay posts (docs.sepay.vn/tich-hop-webhooks.html). */
    private static String sepayBody(long id, String type, long amount, String content) {
        return "{\"id\":" + id + ",\"gateway\":\"MBBank\",\"transactionDate\":\"2026-12-06 11:08:33\","
                + "\"accountNumber\":\"" + SHOP.accountNumber() + "\",\"subAccount\":\"\",\"code\":null,"
                + "\"content\":\"" + content + "\",\"transferType\":\"" + type + "\",\"description\":\"\","
                + "\"transferAmount\":" + amount + ",\"accumulated\":0,\"referenceCode\":\"FT26340000001\"}";
    }

    @Test
    void anotherCustomersOrderIsNotFound() {
        TopupView topup = service.create(1L, BigDecimal.valueOf(100_000));
        assertThatThrownBy(() -> service.get(2L, topup.topupId())).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.cancel(2L, topup.topupId())).isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void theCodeIsFoundWhateverTheBankDoesToTheText() {
        assertThat(TopupService.codeIn("NAP TIEN ltnap000123 FT2610")).contains("LTNAP000123");
        assertThat(TopupService.codeIn("LTNAP-000123")).contains("LTNAP000123");
        assertThat(TopupService.codeIn("LTNAP12")).isEmpty();
        assertThat(LocalDateTime.now(clock)).isEqualTo(InMemoryWallet.NOW);
    }
}
