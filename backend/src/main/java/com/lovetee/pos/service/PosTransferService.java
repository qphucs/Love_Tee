package com.lovetee.pos.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.pos.entity.PosTransferRequest;
import com.lovetee.pos.repository.PosTransferRequestRepository;
import com.lovetee.shop.StoreBankAccount;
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
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * QR bank transfer at the counter. The cashier picks "Chuyển khoản": a request LTQ000123 of the exact amount is opened
 * and shown as a VietQR of the shop account (transfer text = the code). The payment webhook (TopupService, the same
 * provider as the wallet top-ups) hands every transfer naming an LTQ code to {@link #processIncoming}: the right amount
 * makes the request paid, which the counter screen sees by polling, another amount puts it in mismatch. The counter
 * invoice that is paid with it takes it ({@link #useForInvoice}), so one transfer pays one invoice only.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class PosTransferService {

    /** Minutes the QR stays valid at the counter. */
    static final int EXPIRY_MINUTES = 15;
    private static final Pattern CODE = Pattern.compile("LTQ\\d{6}");

    private final PosTransferRequestRepository repository;
    private final StoreSettingsService storeSettingsService;
    private final BankCatalog bankCatalog;
    private final DemoMode demoMode;
    private final Clock clock;

    /** What the counter shows: the QR, the account to type by hand, the status it polls. */
    public record TransferView(Integer transferId, String transferCode, BigDecimal amount, String status,
                               BigDecimal receivedAmount, LocalDateTime paidAt, LocalDateTime expiresAt,
                               String qrImageUrl, String bankName, String accountNumber, String accountHolder,
                               boolean canSimulate) {
    }

    public TransferView create(BigDecimal amount, Integer accountId) {
        if (amount == null || amount.signum() <= 0) {
            throw new BadRequestException("Số tiền chuyển khoản phải lớn hơn 0");
        }
        StoreBankAccount account = storeSettingsService.receivingAccount()
                .orElseThrow(() -> new ConflictException(
                        "Cửa hàng chưa khai báo tài khoản nhận tiền (Cài đặt > Cửa hàng). Tạm thời xác nhận chuyển khoản bằng tay."));
        LocalDateTime now = now();
        PosTransferRequest request = repository.saveAndFlush(PosTransferRequest.builder()
                .amount(amount)
                .status(PosTransferRequest.PENDING)
                .createdByAccountId(accountId)
                .createdAt(now)
                .expiresAt(now.plusMinutes(EXPIRY_MINUTES))
                .build());
        log.info("Counter transfer {} of {} opened by account {}", request.getTransferCode(), amount, accountId);
        return view(request, Optional.of(account));
    }

    /** Polled every 2 seconds by the counter while the QR is shown. */
    @Transactional(readOnly = true)
    public TransferView get(Integer transferId) {
        return view(find(transferId), storeSettingsService.receivingAccount());
    }

    /**
     * One transfer naming an LTQ code, called inside the webhook transaction after its duplicate check: returns the
     * webhook result (matched / mismatch / unmatched) and the request it matched.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public Optional<Matched> processIncoming(String provider, IncomingTransfer transfer) {
        Optional<PosTransferRequest> found = codeIn(transfer.content()).flatMap(repository::findByCodeForUpdate);
        if (found.isEmpty()) {
            return Optional.empty();
        }
        PosTransferRequest request = found.get();
        String result;
        if (!PosTransferRequest.PENDING.equals(request.getStatus()) && !PosTransferRequest.EXPIRED.equals(request.getStatus())) {
            result = PaymentWebhookEvent.UNMATCHED; // already settled: a second transfer, the shop checks it
        } else if (request.getAmount().compareTo(transfer.amount()) != 0) {
            request.setStatus(PosTransferRequest.MISMATCH);
            result = PaymentWebhookEvent.MISMATCH;
        } else {
            request.setStatus(PosTransferRequest.PAID);
            request.setPaidAt(now());
            result = PaymentWebhookEvent.MATCHED;
        }
        if (!PaymentWebhookEvent.UNMATCHED.equals(result)) {
            request.setProvider(provider);
            request.setProviderTransactionId(transfer.providerTransactionId());
            request.setReceivedAmount(transfer.amount());
            repository.save(request);
        }
        log.info("Counter transfer {}: {} ({} received)", request.getTransferCode(), result, transfer.amount());
        return Optional.of(new Matched(request.getTransferId(), request.getTransferCode(), result));
    }

    public record Matched(Integer transferId, String transferCode, String result) {
    }

    /**
     * The counter invoice paid by this transfer: it must be paid, of exactly this amount, and not used yet; it becomes
     * used by the invoice. Called inside the sale transaction (row locked), so two sales never share one transfer.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void useForInvoice(Integer transferId, BigDecimal amount, Integer invoiceId) {
        PosTransferRequest request = repository.findForUpdate(transferId)
                .orElseThrow(() -> new BadRequestException("Không tìm thấy mã chuyển khoản của quầy"));
        if (!PosTransferRequest.PAID.equals(request.getStatus())) {
            throw new ConflictException("Chuyển khoản " + request.getTransferCode() + " chưa nhận được tiền hoặc đã dùng cho hoá đơn khác");
        }
        if (request.getAmount().compareTo(amount) != 0) {
            throw new BadRequestException("Phần chuyển khoản phải bằng số tiền của mã " + request.getTransferCode());
        }
        request.setStatus(PosTransferRequest.USED);
        request.setInvoiceId(invoiceId);
        repository.save(request);
    }

    /** The first LTQ000123 of a transfer text; banks may add spaces, dashes or change the case. */
    public static Optional<String> codeIn(String content) {
        if (content == null) {
            return Optional.empty();
        }
        Matcher matcher = CODE.matcher(content.toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]", ""));
        return matcher.find() ? Optional.of(matcher.group()) : Optional.empty();
    }

    private PosTransferRequest find(Integer transferId) {
        return repository.findById(transferId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy mã chuyển khoản của quầy"));
    }

    private TransferView view(PosTransferRequest request, Optional<StoreBankAccount> account) {
        boolean pending = PosTransferRequest.PENDING.equals(request.getStatus());
        String status = pending && !now().isBefore(request.getExpiresAt()) ? PosTransferRequest.EXPIRED : request.getStatus();
        return new TransferView(request.getTransferId(), request.getTransferCode(), request.getAmount(), status,
                request.getReceivedAmount(), request.getPaidAt(), request.getExpiresAt(),
                account.map(bank -> VietQrLinks.imageUrl(bankCatalog, bank, request.getAmount(), request.getTransferCode())).orElse(null),
                account.flatMap(bank -> bankCatalog.find(bank.bankCode()).map(BankCatalog.Bank::shortName)).orElse(null),
                account.map(StoreBankAccount::accountNumber).orElse(null),
                account.map(StoreBankAccount::accountHolder).orElse(null),
                pending && demoMode.topupSimulationAllowed());
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock);
    }
}
