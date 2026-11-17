package com.lovetee.shop;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.response.FieldErrorResponse;
import com.lovetee.wallet.bank.BankCatalog;
import com.lovetee.wallet.bank.HolderNames;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

/**
 * Information of the one shop (store_settings, one row). Read by the site footer, receipts and the POS app; edited by
 * the admin. A missing row (database built by hand) is created with the name "LoveTee". The row also holds the bank
 * account that receives Ví LoveTee top-ups (admin only, never in the public information).
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class StoreSettingsService {

    static final String DEFAULT_NAME = "LoveTee";
    static final String DEFAULT_FOOTER = "Cảm ơn quý khách. Hẹn gặp lại!";

    private final StoreSettingsRepository repository;
    private final BankCatalog bankCatalog;
    private final Clock clock;

    @Transactional(readOnly = true)
    public StoreInfo info() {
        return repository.findById(StoreSettings.ID).map(StoreInfo::of)
                .orElseGet(() -> new StoreInfo(DEFAULT_NAME, null, null, null, DEFAULT_FOOTER, null));
    }

    /** Admin form: public information + receiving bank account. */
    @Transactional(readOnly = true)
    public StoreSettingsView settings() {
        return repository.findById(StoreSettings.ID).map(StoreSettingsView::of)
                .orElseGet(() -> new StoreSettingsView(DEFAULT_NAME, null, null, null, DEFAULT_FOOTER,
                        null, null, null, null, null));
    }

    /** The account customers transfer top-ups to; empty while the admin has not set it. */
    @Transactional(readOnly = true)
    public Optional<StoreBankAccount> receivingAccount() {
        return repository.findById(StoreSettings.ID)
                .filter(settings -> settings.getBankCode() != null && settings.getBankAccountNumber() != null)
                .map(settings -> new StoreBankAccount(settings.getBankCode(), settings.getBankName(),
                        settings.getBankAccountNumber(), settings.getBankAccountHolder()));
    }

    public StoreSettingsView update(StoreSettingsRequest request, Integer accountId) {
        StoreSettings settings = repository.findById(StoreSettings.ID)
                .orElseGet(() -> StoreSettings.builder().storeSettingsId(StoreSettings.ID).build());
        settings.setStoreName(request.getStoreName().trim());
        settings.setPhone(trimToNull(request.getPhone()));
        settings.setEmail(request.getEmail() == null || request.getEmail().isBlank() ? null
                : request.getEmail().trim().toLowerCase(Locale.ROOT));
        settings.setAddress(trimToNull(request.getAddress()));
        settings.setReceiptFooter(trimToNull(request.getReceiptFooter()));
        if (request.getBankCode() != null || request.getBankAccountNumber() != null || request.getBankAccountHolder() != null) {
            applyBankAccount(settings, request);
        }
        settings.setUpdatedAt(LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS));
        settings.setUpdatedByAccountId(accountId);
        StoreSettingsView saved = StoreSettingsView.of(repository.save(settings));
        log.info("Account {} updated the shop information ({})", accountId, saved.storeName());
        return saved;
    }

    /** All three filled (bank of the list, holder IN HOA KHÔNG DẤU) or all three empty = top-ups closed. */
    private void applyBankAccount(StoreSettings settings, StoreSettingsRequest request) {
        String code = trimToNull(request.getBankCode());
        String number = trimToNull(request.getBankAccountNumber());
        String holder = HolderNames.normalize(request.getBankAccountHolder());
        if (code == null && number == null && holder.isEmpty()) {
            settings.setBankCode(null);
            settings.setBankName(null);
            settings.setBankAccountNumber(null);
            settings.setBankAccountHolder(null);
            return;
        }
        if (code == null || number == null || holder.isEmpty()) {
            throw new BadRequestException("Nhập đủ ngân hàng, số tài khoản và tên chủ tài khoản (hoặc để trống cả ba)",
                    List.of(new FieldErrorResponse(code == null ? "bankCode" : number == null ? "bankAccountNumber"
                            : "bankAccountHolder", "Bắt buộc khi khai báo tài khoản nhận tiền nạp")));
        }
        BankCatalog.Bank bank = bankCatalog.find(code).orElseThrow(() -> new BadRequestException("Ngân hàng không hợp lệ",
                List.of(new FieldErrorResponse("bankCode", "Chọn ngân hàng trong danh sách"))));
        settings.setBankCode(bank.code());
        settings.setBankName(bank.shortName());
        settings.setBankAccountNumber(number);
        settings.setBankAccountHolder(holder);
    }

    private static String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
