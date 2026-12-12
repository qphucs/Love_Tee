package com.lovetee.pos.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.config.ClockConfig;
import com.lovetee.pos.dto.PosDtos.SaleHoldResponse;
import com.lovetee.pos.entity.PosSaleHold;
import com.lovetee.pos.repository.PosSaleHoldRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;

/**
 * The 30-minute limit of a counter sale. Starting a sale, or extending it, sets expires_at = now + 30 minutes. A payment
 * for a sale whose hold has run out is refused (409) until the seller extends it. Only the time is held: no stock.
 */
@Service
@RequiredArgsConstructor
public class PosSaleHoldService {

    public static final int HOLD_MINUTES = 30;
    static final int KEY_MAX_LENGTH = 64;

    private final PosSaleHoldRepository holdRepository;
    private final Clock clock;

    private LocalDateTime now() {
        return LocalDateTime.now(clock.withZone(ClockConfig.SHOP_ZONE)).truncatedTo(ChronoUnit.SECONDS);
    }

    /** Opens the hold of a new sale; an existing open one is returned as it is. */
    @Transactional
    public SaleHoldResponse start(Integer staffId, String key) {
        String normalized = normalize(key);
        PosSaleHold hold = holdRepository.findByStaffIdAndHoldKey(staffId, normalized).orElse(null);
        if (hold == null) {
            LocalDateTime at = now();
            hold = holdRepository.save(PosSaleHold.builder()
                    .staffId(staffId).holdKey(normalized).createdAt(at).expiresAt(at.plusMinutes(HOLD_MINUTES))
                    .extendedCount(0).build());
        } else if (hold.getClosedAt() != null) {
            // the same tab reopened after it was closed: a fresh 30 minutes
            LocalDateTime at = now();
            hold.setClosedAt(null);
            hold.setCreatedAt(at);
            hold.setExpiresAt(at.plusMinutes(HOLD_MINUTES));
            hold.setExtendedCount(0);
        }
        return toResponse(hold);
    }

    /** Gives the sale 30 more minutes (the seller's choice, also after it ran out). */
    @Transactional
    public SaleHoldResponse extend(Integer staffId, String key) {
        PosSaleHold hold = openHold(staffId, normalize(key));
        hold.setExpiresAt(now().plusMinutes(HOLD_MINUTES));
        hold.setExtendedCount(hold.getExtendedCount() + 1);
        return toResponse(hold);
    }

    /** The tab is closed or paid: the hold is closed (idempotent). */
    @Transactional
    public void close(Integer staffId, String key) {
        holdRepository.findByStaffIdAndHoldKey(staffId, normalize(key)).ifPresent((hold) -> {
            if (hold.getClosedAt() == null) hold.setClosedAt(now());
        });
    }

    @Transactional(readOnly = true)
    public List<SaleHoldResponse> open(Integer staffId) {
        return holdRepository.findByStaffIdAndClosedAtIsNullOrderByCreatedAtAsc(staffId).stream().map(this::toResponse).toList();
    }

    /**
     * Before a payment: the sale must have its hold open and not run out. A sale without a key (an older client) is not
     * checked; a key with no hold yet starts one.
     */
    @Transactional
    public void assertPayable(Integer staffId, String key) {
        if (key == null || key.isBlank()) return;
        String normalized = normalize(key);
        PosSaleHold hold = holdRepository.findByStaffIdAndHoldKey(staffId, normalized).orElse(null);
        if (hold == null) {
            start(staffId, normalized);
            return;
        }
        if (hold.getClosedAt() != null) {
            throw new ConflictException("Đơn này đã đóng hoặc đã thanh toán. Hãy lập đơn mới.");
        }
        if (!now().isBefore(hold.getExpiresAt())) {
            throw new ConflictException("Đơn đã quá " + HOLD_MINUTES + " phút. Hãy gia hạn thêm " + HOLD_MINUTES + " phút để thanh toán.");
        }
    }

    private PosSaleHold openHold(Integer staffId, String key) {
        PosSaleHold hold = holdRepository.findByStaffIdAndHoldKey(staffId, key)
                .orElseThrow(() -> new BadRequestException("Đơn này chưa được mở hoặc không còn tồn tại."));
        if (hold.getClosedAt() != null) {
            throw new ConflictException("Đơn này đã đóng hoặc đã thanh toán. Hãy lập đơn mới.");
        }
        return hold;
    }

    private static String normalize(String key) {
        if (key == null || key.isBlank() || key.length() > KEY_MAX_LENGTH) {
            throw new BadRequestException("Mã đơn tại quầy không hợp lệ");
        }
        return key.trim();
    }

    private SaleHoldResponse toResponse(PosSaleHold hold) {
        return new SaleHoldResponse(hold.getHoldKey(), hold.getCreatedAt(), hold.getExpiresAt(), hold.getExtendedCount(),
                !now().isBefore(hold.getExpiresAt()));
    }
}
