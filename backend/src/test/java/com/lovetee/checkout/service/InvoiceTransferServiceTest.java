package com.lovetee.checkout.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.lovetee.checkout.dto.TransferInstruction;
import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.entity.InvoiceHistory;
import com.lovetee.checkout.entity.PaymentTransaction;
import com.lovetee.checkout.repository.InvoiceHistoryRepository;
import com.lovetee.checkout.repository.InvoiceRepository;
import com.lovetee.shop.StoreBankAccount;
import com.lovetee.shop.StoreSettingsService;
import com.lovetee.wallet.bank.BankCatalog;
import com.lovetee.wallet.config.DemoMode;
import com.lovetee.wallet.gateway.IncomingTransfer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

/**
 * Bank transfer of an online order through the payment webhook: the exact amount with the invoice code confirms the
 * payment (same path as the admin's manual confirmation), anything else is only written in the order history.
 */
class InvoiceTransferServiceTest {

    private static final StoreBankAccount SHOP = new StoreBankAccount("MB", "MB Bank", "0399182294", "VU QUANG PHUC");
    private static final String CODE = "INV202612060001";

    private final InvoiceRepository invoices = mock(InvoiceRepository.class);
    private final InvoiceHistoryRepository histories = mock(InvoiceHistoryRepository.class);
    private final InvoiceStatusService statusService = mock(InvoiceStatusService.class);
    private final StoreSettingsService storeSettings = mock(StoreSettingsService.class);
    private InvoiceTransferService service;

    @BeforeEach
    void setUp() {
        when(invoices.findByCodeForUpdate(anyString())).thenReturn(Optional.empty());
        when(storeSettings.receivingAccount()).thenReturn(Optional.of(SHOP));
        service = new InvoiceTransferService(invoices, histories, statusService, storeSettings,
                new BankCatalog(new ObjectMapper()), mock(DemoMode.class),
                Clock.fixed(Instant.parse("2026-12-06T04:00:00Z"), ZoneId.of("Asia/Ho_Chi_Minh")));
    }

    private Invoice awaiting(String status, long transfer) {
        Invoice invoice = Invoice.builder().invoiceId(7L).invoiceCode(CODE).invoiceStatus(status)
                .grandTotal(BigDecimal.valueOf(transfer)).build();
        invoice.addTransaction(PaymentTransaction.builder().paymentMethod("bank_transfer")
                .amount(BigDecimal.valueOf(transfer)).status("pending").build());
        when(invoices.findByCodeForUpdate(CODE)).thenReturn(Optional.of(invoice));
        return invoice;
    }

    private static IncomingTransfer transfer(long amount, String content) {
        return new IncomingTransfer("92704", BigDecimal.valueOf(amount), content, SHOP.accountNumber(), null);
    }

    @Test
    void theExactAmountWithTheInvoiceCodeConfirmsThePayment() {
        Invoice invoice = awaiting("pending", 474_444);

        var matched = service.processIncoming("sepay", transfer(474_444, "MBVCB.1234.inv202612060001.CT tu 0123"));

        assertThat(matched).get().satisfies(m -> {
            assertThat(m.result()).isEqualTo("matched");
            assertThat(m.invoiceCode()).isEqualTo(CODE);
        });
        verify(statusService).confirmPayment(invoice, "SEPAY-92704", null);
        verifyNoInteractions(histories);
    }

    @Test
    void anotherAmountIsAMismatchWrittenInTheHistoryAndNothingIsConfirmed() {
        awaiting("pending", 474_444);

        var matched = service.processIncoming("sepay", transfer(400_000, CODE));

        assertThat(matched).get().extracting(InvoiceTransferService.Matched::result).isEqualTo("mismatch");
        verify(statusService, never()).confirmPayment(any(), any(), any());
        ArgumentCaptor<InvoiceHistory> note = ArgumentCaptor.forClass(InvoiceHistory.class);
        verify(histories).save(note.capture());
        assertThat(note.getValue().getNote()).contains("400.000").contains("474.444");
    }

    @Test
    void moneyForACancelledOrderIsRecordedForTheShopToRefund() {
        awaiting("cancelled", 474_444);

        var matched = service.processIncoming("sepay", transfer(474_444, CODE));

        assertThat(matched).get().extracting(InvoiceTransferService.Matched::result).isEqualTo("unmatched");
        verify(statusService, never()).confirmPayment(any(), any(), any());
        verify(histories).save(any(InvoiceHistory.class));
    }

    @Test
    void aTextWithoutAnInvoiceCodeIsLeftToTheTopups() {
        assertThat(service.processIncoming("sepay", transfer(100_000, "LTNAP000001 nap vi"))).isEmpty();
        verifyNoInteractions(statusService, histories);
    }

    @Test
    void theCodeIsFoundWhateverTheBankDoesToTheText() {
        assertThat(InvoiceTransferService.codesIn("ck INV202612060001 thanh toan")).first().isEqualTo(CODE);
        assertThat(InvoiceTransferService.codesIn("inv-2026-1206-0001")).contains(CODE);
        // digits glued after the code by the bank: every possible length is tried
        assertThat(InvoiceTransferService.codesIn("INV202612060001123456")).contains(CODE, "INV2026120600011");
        assertThat(InvoiceTransferService.codesIn("chuyen tien")).isEmpty();
        assertThat(InvoiceTransferService.codesIn(null)).isEmpty();
    }

    @Test
    void theOrderPageGetsTheShopAccountTheAmountTheCodeAndASepayQr() {
        Invoice invoice = awaiting("pending", 474_444);

        TransferInstruction instruction = service.instructionFor(invoice);

        assertThat(instruction.accountNumber()).isEqualTo("0399182294");
        assertThat(instruction.amount()).isEqualByComparingTo("474444");
        assertThat(instruction.content()).isEqualTo(CODE);
        assertThat(instruction.qrImageUrl()).startsWith("https://qr.sepay.vn/img?")
                .contains("acc=0399182294").contains("bank=970422").contains("amount=474444").contains("des=" + CODE);

        invoice.setInvoiceStatus("cancelled");
        assertThat(service.instructionFor(invoice)).isNull();
    }
}
