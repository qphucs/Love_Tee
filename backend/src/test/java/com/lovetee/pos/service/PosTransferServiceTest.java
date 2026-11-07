package com.lovetee.pos.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.pos.entity.PosTransferRequest;
import com.lovetee.pos.repository.PosTransferRequestRepository;
import com.lovetee.shop.StoreSettingsService;
import com.lovetee.wallet.bank.BankCatalog;
import com.lovetee.wallet.config.DemoMode;
import com.lovetee.wallet.entity.PaymentWebhookEvent;
import com.lovetee.wallet.gateway.IncomingTransfer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Counter QR transfer: matched by its LTQ code, right amount only, and one transfer pays one invoice. */
class PosTransferServiceTest {

    private static final LocalDateTime NOW = LocalDateTime.of(2026, 10, 31, 10, 0);

    private PosTransferRequestRepository repository;
    private PosTransferService service;
    private PosTransferRequest request;

    @BeforeEach
    void setUp() {
        repository = mock(PosTransferRequestRepository.class);
        when(repository.save(any())).thenAnswer(call -> call.getArgument(0));
        ZoneId vn = ZoneId.of("Asia/Ho_Chi_Minh");
        service = new PosTransferService(repository, mock(StoreSettingsService.class), mock(BankCatalog.class),
                mock(DemoMode.class), Clock.fixed(NOW.atZone(vn).toInstant(), vn));
        request = PosTransferRequest.builder().transferId(3).transferCode("LTQ000003").amount(BigDecimal.valueOf(50_000))
                .status(PosTransferRequest.PENDING).createdAt(NOW).expiresAt(NOW.plusMinutes(15)).build();
        when(repository.findByCodeForUpdate("LTQ000003")).thenReturn(Optional.of(request));
        when(repository.findForUpdate(3)).thenReturn(Optional.of(request));
    }

    private static IncomingTransfer transfer(long amount, String content) {
        return new IncomingTransfer("BANK-1", BigDecimal.valueOf(amount), content, "0386123456", NOW);
    }

    @Test
    void theCodeIsFoundWhateverTheBankDoesToTheText() {
        assertThat(PosTransferService.codeIn("ltq-000003 thanh toan")).contains("LTQ000003");
        assertThat(PosTransferService.codeIn("LTNAP000003 nap vi")).isEmpty();
    }

    @Test
    void theRightAmountMakesTheRequestPaid() {
        var matched = service.processIncoming("demo", transfer(50_000, "LTQ000003 thanh toan"));

        assertThat(matched).get().extracting(PosTransferService.Matched::result).isEqualTo(PaymentWebhookEvent.MATCHED);
        assertThat(request.getStatus()).isEqualTo(PosTransferRequest.PAID);
        assertThat(request.getPaidAt()).isEqualTo(NOW);
    }

    @Test
    void anotherAmountIsAMismatchAndCannotPay() {
        service.processIncoming("demo", transfer(40_000, "LTQ000003"));

        assertThat(request.getStatus()).isEqualTo(PosTransferRequest.MISMATCH);
        assertThatThrownBy(() -> service.useForInvoice(3, BigDecimal.valueOf(50_000), 30)).isInstanceOf(ConflictException.class);
    }

    @Test
    void aPaidTransferPaysOneInvoiceOnly() {
        service.processIncoming("demo", transfer(50_000, "LTQ000003"));

        assertThatThrownBy(() -> service.useForInvoice(3, BigDecimal.valueOf(60_000), 30)).isInstanceOf(BadRequestException.class);
        service.useForInvoice(3, BigDecimal.valueOf(50_000), 30);
        assertThat(request.getStatus()).isEqualTo(PosTransferRequest.USED);
        assertThat(request.getInvoiceId()).isEqualTo(30);
        assertThatThrownBy(() -> service.useForInvoice(3, BigDecimal.valueOf(50_000), 31)).isInstanceOf(ConflictException.class);
    }

    @Test
    void aTransferNamingNoCounterCodeIsLeftToTheWallet() {
        assertThat(service.processIncoming("demo", transfer(50_000, "LTNAP000001 nap vi"))).isEmpty();
    }
}
