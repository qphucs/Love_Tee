package com.lovetee.checkout.service;

import com.lovetee.checkout.dto.TransferInstruction;
import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.entity.InvoiceHistory;
import com.lovetee.checkout.entity.InvoiceStatus;
import com.lovetee.checkout.repository.InvoiceHistoryRepository;
import com.lovetee.checkout.repository.InvoiceRepository;
import com.lovetee.common.util.MoneyFormat;
import com.lovetee.shop.StoreSettingsService;
import com.lovetee.wallet.bank.BankCatalog;
import com.lovetee.wallet.config.DemoMode;
import com.lovetee.wallet.entity.PaymentWebhookEvent;
import com.lovetee.wallet.gateway.IncomingTransfer;
import com.lovetee.wallet.gateway.VietQrLinks;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Bank transfer of an online order. The order page shows the shop account, the amount still to transfer and a SePay QR
 * whose transfer text is the invoice code (INV202612060001). The payment webhook (TopupService, the same provider as the
 * wallet top-ups) hands every transfer to {@link #processIncoming}: the exact amount marks the order paid — the same
 * path as the admin's manual "Đã nhận chuyển khoản" — another amount or an order no longer waiting is written in the
 * order history for the shop to check, nothing is confirmed.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class InvoiceTransferService {

    /** INV + yyyyMMdd + daily sequence of at least 4 digits (InvoiceCodeGenerator). */
    private static final Pattern TOKEN = Pattern.compile("(?<![A-Z0-9])INV\\d{12,14}(?!\\d)");
    private static final Pattern SQUEEZED = Pattern.compile("INV(\\d{12,})");

    private final InvoiceRepository invoiceRepository;
    private final InvoiceHistoryRepository historyRepository;
    private final InvoiceStatusService invoiceStatusService;
    private final StoreSettingsService storeSettingsService;
    private final BankCatalog bankCatalog;
    private final DemoMode demoMode;
    private final Clock clock;

    public record Matched(Long invoiceId, String invoiceCode, String result) {
    }

    /**
     * What the customer needs to pay an online order awaiting its transfer; null when nothing is awaited or the shop has
     * not set its receiving account (the page then only says the shop waits).
     */
    public TransferInstruction instructionFor(Invoice invoice) {
        BigDecimal amount = InvoiceWalletPayments.awaitedTransfer(invoice);
        if (invoice.isPos() || amount.signum() <= 0 || !InvoiceStatus.PENDING.getCode().equals(invoice.getInvoiceStatus())) {
            return null;
        }
        return storeSettingsService.receivingAccount()
                .map(account -> new TransferInstruction(
                        bankCatalog.find(account.bankCode()).map(BankCatalog.Bank::shortName).orElse(account.bankName()),
                        account.accountNumber(), account.accountHolder(), amount, invoice.getInvoiceCode(),
                        VietQrLinks.sepayImageUrl(bankCatalog, account, amount, invoice.getInvoiceCode()),
                        demoMode.topupSimulationAllowed()))
                .orElse(null);
    }

    /**
     * One transfer reported by the provider, inside the webhook transaction after its duplicate check. Empty when the
     * text names no existing invoice (the transfer may be a top-up); otherwise the webhook result.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public Optional<Matched> processIncoming(String provider, IncomingTransfer transfer) {
        Optional<Invoice> found = Optional.empty();
        for (String code : codesIn(transfer.content())) {
            found = invoiceRepository.findByCodeForUpdate(code);
            if (found.isPresent()) {
                break;
            }
        }
        if (found.isEmpty()) {
            return Optional.empty();
        }
        Invoice invoice = found.get();
        String reference = provider.toUpperCase(Locale.ROOT) + "-" + transfer.providerTransactionId();
        BigDecimal awaited = InvoiceWalletPayments.awaitedTransfer(invoice);
        String received = MoneyFormat.vnd(transfer.amount());
        String result;
        if (invoice.isPos() || awaited.signum() <= 0 || !InvoiceStatus.PENDING.getCode().equals(invoice.getInvoiceStatus())) {
            result = PaymentWebhookEvent.UNMATCHED;
            note(invoice, "Nhận chuyển khoản " + received + " (mã GD " + reference + ") khi đơn không còn chờ thanh toán"
                    + " – cửa hàng kiểm tra và hoàn tiền cho khách nếu cần");
        } else if (awaited.compareTo(transfer.amount()) != 0) {
            result = PaymentWebhookEvent.MISMATCH;
            note(invoice, "Nhận chuyển khoản " + received + " (mã GD " + reference + ") nhưng đơn cần "
                    + MoneyFormat.vnd(awaited) + " – cửa hàng kiểm tra trước khi xác nhận");
        } else {
            invoiceStatusService.confirmPayment(invoice, reference, null);
            result = PaymentWebhookEvent.MATCHED;
        }
        log.info("Transfer {} for invoice {}: {} ({} received, {} awaited)", reference, invoice.getInvoiceCode(), result,
                transfer.amount(), awaited);
        return Optional.of(new Matched(invoice.getInvoiceId(), invoice.getInvoiceCode(), result));
    }

    /**
     * Invoice codes a transfer text may name, most likely first. Banks change the case, add their own prefix, and may
     * drop the spaces or glue digits after the code, so the squeezed text is also tried with every possible length.
     */
    static List<String> codesIn(String content) {
        if (content == null) {
            return List.of();
        }
        String upper = content.toUpperCase(Locale.ROOT);
        Set<String> codes = new LinkedHashSet<>();
        Matcher token = TOKEN.matcher(upper.replaceAll("[^A-Z0-9]+", " "));
        while (token.find()) {
            codes.add(token.group());
        }
        Matcher squeezed = SQUEEZED.matcher(upper.replaceAll("[^A-Z0-9]", ""));
        while (squeezed.find()) {
            String digits = squeezed.group(1);
            for (int length = 12; length <= Math.min(14, digits.length()); length++) {
                codes.add("INV" + digits.substring(0, length));
            }
        }
        return new ArrayList<>(codes);
    }

    private void note(Invoice invoice, String note) {
        historyRepository.save(InvoiceHistory.builder()
                .invoiceId(invoice.getInvoiceId())
                .statusFrom(invoice.getInvoiceStatus())
                .statusTo(invoice.getInvoiceStatus())
                .note(note)
                .createdAt(LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS))
                .build());
    }
}
