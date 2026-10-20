package com.lovetee.shop;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Locale;

/**
 * Information of the one shop (store_settings, one row). Read by the site footer, receipts and the POS app; edited by
 * the admin. A missing row (database built by hand) is created with the name "LoveTee".
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class StoreSettingsService {

    static final String DEFAULT_NAME = "LoveTee";
    static final String DEFAULT_FOOTER = "Cảm ơn quý khách. Hẹn gặp lại!";

    private final StoreSettingsRepository repository;
    private final Clock clock;

    @Transactional(readOnly = true)
    public StoreInfo info() {
        return repository.findById(StoreSettings.ID).map(StoreInfo::of)
                .orElseGet(() -> new StoreInfo(DEFAULT_NAME, null, null, null, DEFAULT_FOOTER, null));
    }

    public StoreInfo update(StoreSettingsRequest request, Integer accountId) {
        StoreSettings settings = repository.findById(StoreSettings.ID)
                .orElseGet(() -> StoreSettings.builder().storeSettingsId(StoreSettings.ID).build());
        settings.setStoreName(request.getStoreName().trim());
        settings.setPhone(trimToNull(request.getPhone()));
        settings.setEmail(request.getEmail() == null || request.getEmail().isBlank() ? null
                : request.getEmail().trim().toLowerCase(Locale.ROOT));
        settings.setAddress(trimToNull(request.getAddress()));
        settings.setReceiptFooter(trimToNull(request.getReceiptFooter()));
        settings.setUpdatedAt(LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS));
        settings.setUpdatedByAccountId(accountId);
        StoreInfo saved = StoreInfo.of(repository.save(settings));
        log.info("Account {} updated the shop information ({})", accountId, saved.storeName());
        return saved;
    }

    private static String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
