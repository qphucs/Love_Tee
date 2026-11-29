package com.lovetee.minigame;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.config.ClockConfig;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.voucher.entity.CustomerVoucher;
import com.lovetee.voucher.entity.Voucher;
import com.lovetee.voucher.repository.CustomerVoucherRepository;
import com.lovetee.voucher.repository.VoucherRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Transactional
public class CardFlipService {
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final BigDecimal MIN_ORDER = BigDecimal.valueOf(200_000);
    private static final List<Prize> PRIZES = List.of(new Prize(10_000, 60), new Prize(20_000, 30), new Prize(50_000, 10));
    private final CardFlipPlayRepository plays;
    private final CustomerProfileRepository customers;
    private final VoucherRepository vouchers;
    private final CustomerVoucherRepository wallet;
    private final Clock clock;

    public record Prize(int amount, int chancePercent) {}
    public record Result(Long playId, int cardIndex, String code, BigDecimal amount, BigDecimal minOrder,
                         LocalDateTime playedAt, LocalDateTime expiresAt) {}
    public record State(boolean playedToday, LocalDateTime nextPlayAt, Result todayResult,
                        List<Result> recentResults, List<Prize> prizes, BigDecimal minOrder, int validDays) {}

    @Transactional(readOnly = true)
    public State state(Integer customerId) {
        LocalDate today = now().toLocalDate();
        Result result = plays.findByCustomerIdAndPlayedOn(customerId, today).map(this::result).orElse(null);
        return new State(result != null, today.plusDays(1).atStartOfDay(), result,
                plays.findTop7ByCustomerIdOrderByPlayedOnDesc(customerId).stream().map(this::result).toList(),
                PRIZES, MIN_ORDER, 7);
    }

    /** Customer row lock and DB unique key enforce one award per Vietnam calendar day across tabs/servers.
     * Retrying a completed request returns the same award, even if a different card was selected. */
    public Result play(Integer customerId, Integer cardIndex) {
        if (cardIndex == null || cardIndex < 0 || cardIndex > 5) {
            throw new BadRequestException("Vui lòng chọn một trong 6 thẻ.");
        }
        customers.findForUpdate(customerId.longValue())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy khách hàng."));
        LocalDateTime now = now();
        var existing = plays.findByCustomerIdAndPlayedOn(customerId, now.toLocalDate());
        if (existing.isPresent()) return result(existing.get());

        int amount = prizeForRoll(RANDOM.nextInt(100));
        LocalDateTime expiresAt = now.plusDays(7);
        // Each winning code is private, belongs to this customer and can be redeemed only once.
        Voucher voucher = new Voucher();
        voucher.setCode("FLIP-" + UUID.randomUUID().toString().replace("-", "").substring(0, 24).toUpperCase(java.util.Locale.ROOT));
        voucher.setTitle("Quà lật thẻ LoveTee - giảm " + amount + "đ");
        voucher.setDiscountType("fixed");
        voucher.setDiscountValue(BigDecimal.valueOf(amount));
        voucher.setMinInvoiceValue(MIN_ORDER);
        voucher.setUsageLimit(1);
        voucher.setIsPublic(false);
        voucher.setStartDate(now);
        voucher.setEndDate(expiresAt);
        vouchers.save(voucher);

        CustomerVoucher reward = new CustomerVoucher();
        reward.setCustomerId(customerId);
        reward.setVoucher(voucher);
        reward.setStatus("available");
        reward.setAssignedAt(now);
        reward.setExpiresAt(expiresAt);
        wallet.save(reward);

        CardFlipPlay play = new CardFlipPlay();
        play.setCustomerId(customerId);
        play.setPlayedOn(now.toLocalDate());
        play.setPlayedAt(now);
        play.setCardIndex(cardIndex);
        play.setReward(reward);
        return result(plays.save(play));
    }

    static int prizeForRoll(int roll) {
        if (roll < 0 || roll >= 100) throw new IllegalArgumentException("Roll outside 0..99");
        int cumulative = 0;
        for (Prize prize : PRIZES) {
            cumulative += prize.chancePercent();
            if (roll < cumulative) return prize.amount();
        }
        throw new IllegalStateException("Prize probabilities must total 100");
    }

    private Result result(CardFlipPlay play) {
        CustomerVoucher reward = play.getReward();
        Voucher voucher = reward.getVoucher();
        return new Result(play.getPlayId(), play.getCardIndex(), voucher.getCode(), voucher.getDiscountValue(),
                voucher.getMinInvoiceValue(), play.getPlayedAt(), reward.getExpiresAt());
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock.withZone(ClockConfig.SHOP_ZONE)).truncatedTo(ChronoUnit.SECONDS);
    }
}
