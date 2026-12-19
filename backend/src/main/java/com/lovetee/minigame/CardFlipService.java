package com.lovetee.minigame;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.config.ClockConfig;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.product.repository.ProductVariantRepository;
import com.lovetee.voucher.entity.CustomerVoucher;
import com.lovetee.voucher.entity.Voucher;
import com.lovetee.voucher.entity.VoucherChannel;
import com.lovetee.voucher.repository.CustomerVoucherRepository;
import com.lovetee.voucher.repository.VoucherRepository;
import com.lovetee.voucher.service.VoucherGifts;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;
import java.util.random.RandomGenerator;

/**
 * Mini game "Gắp gấu" (claw machine). Three free plays per customer per Vietnam calendar day. The server draws the
 * prize: a miss, a private money-off voucher, or a private gift voucher (one gift item handed over with the next
 * order, stock checked by the gift voucher rules). Prizes land in the customer's voucher wallet.
 * <p>
 * Each prize is one shared private voucher ("voucher mẫu": GAPGAU-10K, GAPGAU-20K, GAPGAU-50K, GAPGAU-QUA-&lt;variant&gt;);
 * a win adds a record of it to the winner's wallet, valid 7 days, used once. The admin list therefore shows one row per
 * prize, and switching a prize voucher off stops that prize (the play then counts as a miss).
 * Table card_flip_plays is kept from the earlier card flip game.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class CardFlipService {
    public static final int DAILY_PLAYS = 3;
    public static final int VALID_DAYS = 7;
    static final BigDecimal MIN_ORDER = BigDecimal.valueOf(200_000);
    static final int FALLBACK_AMOUNT = 10_000;
    static final List<Prize> PRIZES = List.of(
            new Prize(PrizeType.MISS, null, 30, "Gắp trượt"),
            new Prize(PrizeType.VOUCHER, 10_000, 30, "Voucher giảm 10K"),
            new Prize(PrizeType.VOUCHER, 20_000, 15, "Voucher giảm 20K"),
            new Prize(PrizeType.VOUCHER, 50_000, 5, "Voucher giảm 50K"),
            new Prize(PrizeType.GIFT, null, 20, "Quà tặng"));

    private final CardFlipPlayRepository plays;
    private final CustomerProfileRepository customers;
    private final VoucherRepository vouchers;
    private final CustomerVoucherRepository wallet;
    static final String TEMPLATE_PREFIX = "GAPGAU-";
    /** Prize vouchers never end by themselves: each winner's record carries its own 7-day expiry. */
    static final LocalDateTime TEMPLATE_END = LocalDateTime.of(2099, 12, 31, 23, 59);

    private final ProductVariantRepository variants;
    private final VoucherGifts gifts;
    private final Clock clock;
    /** Replaced in tests. */
    RandomGenerator random = new SecureRandom();

    public enum PrizeType {
        MISS, VOUCHER, GIFT;

        public String code() {
            return name().toLowerCase(Locale.ROOT);
        }

        static PrizeType of(String code) {
            return code == null ? VOUCHER : valueOf(code.toUpperCase(Locale.ROOT));
        }
    }

    public record Prize(PrizeType type, Integer amount, int chancePercent, String label) {}

    /** amount: money-off vouchers only; gift*: gift vouchers only; code null for a miss. */
    public record Result(Long playId, int playNo, int position, String prizeType, String code, BigDecimal amount,
                         BigDecimal minOrder, String giftName, String giftImageUrl, LocalDateTime playedAt,
                         LocalDateTime expiresAt) {}

    public record State(int dailyPlays, int playsLeft, LocalDateTime nextPlayAt, List<Result> todayResults,
                        List<Result> recentResults, List<Prize> prizes, BigDecimal minOrder, int validDays) {}

    @Transactional(readOnly = true)
    public State state(Integer customerId) {
        LocalDate today = now().toLocalDate();
        List<Result> todays = plays.findByCustomerIdAndPlayedOnOrderByPlayNo(customerId, today).stream()
                .map(this::result).toList();
        return new State(DAILY_PLAYS, Math.max(0, DAILY_PLAYS - todays.size()), today.plusDays(1).atStartOfDay(),
                todays, plays.findTop9ByCustomerIdOrderByPlayedAtDescPlayIdDesc(customerId).stream().map(this::result).toList(),
                PRIZES, MIN_ORDER, VALID_DAYS);
    }

    /** The customer row lock and the unique key (customer, day, play_no) keep it to three plays a day across tabs. */
    public Result play(Integer customerId, Integer position) {
        if (position == null || position < 0 || position > 5) {
            throw new BadRequestException("Vui lòng chọn vị trí gắp từ 1 đến 6.");
        }
        customers.findForUpdate(customerId.longValue())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy khách hàng."));
        LocalDateTime now = now();
        long played = plays.countByCustomerIdAndPlayedOn(customerId, now.toLocalDate());
        if (played >= DAILY_PLAYS) {
            throw new ConflictException("Bạn đã dùng hết " + DAILY_PLAYS + " lượt gắp hôm nay, quay lại vào ngày mai nhé.");
        }

        Prize prize = prizeForRoll(random.nextInt(100));
        CardFlipPlay play = new CardFlipPlay();
        play.setCustomerId(customerId);
        play.setPlayedOn(now.toLocalDate());
        play.setPlayedAt(now);
        play.setCardIndex(position);
        play.setPlayNo((int) played + 1);

        Voucher won = switch (prize.type()) {
            case MISS -> null;
            case VOUCHER -> moneyOff(prize.amount(), now);
            case GIFT -> {
                Integer giftVariant = pickGift();
                // No gift in stock: the customer still gets a prize instead of an empty gift.
                yield giftVariant == null ? moneyOff(FALLBACK_AMOUNT, now) : giftVoucher(giftVariant, now);
            }
        };
        if (won == null || !usable(won, now)) {
            play.setPrizeType(PrizeType.MISS.code()); // a miss, or a prize the admin switched off
        } else {
            play.setPrizeType("gift".equals(won.getDiscountType()) ? PrizeType.GIFT.code() : PrizeType.VOUCHER.code());
            play.setReward(issue(customerId, won, now));
        }
        return result(plays.save(play));
    }

    static Prize prizeForRoll(int roll) {
        if (roll < 0 || roll >= 100) throw new IllegalArgumentException("Roll outside 0..99");
        int cumulative = 0;
        for (Prize prize : PRIZES) {
            cumulative += prize.chancePercent();
            if (roll < cumulative) return prize;
        }
        throw new IllegalStateException("Prize probabilities must total 100");
    }

    /** A random gift item that is switched on and has at least one unit not promised to pending orders. */
    private Integer pickGift() {
        List<Integer> inStock = variants.findActiveGiftVariantIds().stream()
                .filter(id -> gifts.ofVariant(id, 1).map(gift -> gift.active() && gift.available() >= 1).orElse(false))
                .toList();
        return inStock.isEmpty() ? null : inStock.get(random.nextInt(inStock.size()));
    }

    /** The shared private voucher of a money-off prize (GAPGAU-10K...), created the first time it is won. */
    private Voucher moneyOff(int amount, LocalDateTime now) {
        return template(TEMPLATE_PREFIX + amount / 1000 + "K", now, voucher -> {
            voucher.setTitle("Gắp gấu LoveTee - giảm " + amount / 1000 + "K");
            voucher.setDiscountType("fixed");
            voucher.setDiscountValue(BigDecimal.valueOf(amount));
            voucher.setMinInvoiceValue(MIN_ORDER);
        });
    }

    /** The shared private voucher of a gift prize, one per gift item (GAPGAU-QUA-&lt;variant&gt;). */
    private Voucher giftVoucher(Integer variantId, LocalDateTime now) {
        return template(TEMPLATE_PREFIX + "QUA-" + variantId, now, voucher -> {
            String name = gifts.ofVariant(variantId, 1).map(VoucherGifts.Gift::name).orElse("quà tặng");
            voucher.setTitle("Gắp gấu LoveTee - quà " + name);
            voucher.setDiscountType("gift");
            voucher.setDiscountValue(BigDecimal.ZERO);
            voucher.setMinInvoiceValue(BigDecimal.ZERO);
            voucher.setGiftVariantId(variantId);
            voucher.setGiftQuantity(1);
        });
    }

    /**
     * The prize voucher of this code, created when missing: private, no overall limit (each winner's record is used
     * once), online and in store, never ending by itself. Creation takes an application lock so two winners at the same
     * moment never insert the same code twice.
     */
    private Voucher template(String code, LocalDateTime now, java.util.function.Consumer<Voucher> prize) {
        return vouchers.findByCode(code).orElseGet(() -> {
            vouchers.lockPrizeTemplates();
            return vouchers.findByCode(code).orElseGet(() -> {
                Voucher voucher = new Voucher();
                voucher.setCode(code);
                voucher.setUsageLimit(0);
                voucher.setIsPublic(false);
                voucher.setChannel(VoucherChannel.ALL.getCode());
                voucher.setStartDate(now);
                voucher.setEndDate(TEMPLATE_END);
                prize.accept(voucher);
                return vouchers.saveAndFlush(voucher);
            });
        });
    }

    /** A prize voucher the admin left switched on and in its dates. */
    private static boolean usable(Voucher voucher, LocalDateTime now) {
        return Boolean.TRUE.equals(voucher.getIsActive())
                && (voucher.getStartDate() == null || !voucher.getStartDate().isAfter(now))
                && (voucher.getEndDate() == null || voucher.getEndDate().isAfter(now));
    }

    /** A record of the prize voucher in the winner's wallet, valid 7 days. */
    private CustomerVoucher issue(Integer customerId, Voucher voucher, LocalDateTime now) {
        LocalDateTime expiresAt = now.plusDays(VALID_DAYS);
        CustomerVoucher reward = new CustomerVoucher();
        reward.setCustomerId(customerId);
        reward.setVoucher(voucher);
        reward.setStatus("available");
        reward.setAssignedAt(now);
        reward.setExpiresAt(voucher.getEndDate() != null && voucher.getEndDate().isBefore(expiresAt) ? voucher.getEndDate() : expiresAt);
        return wallet.save(reward);
    }

    private Result result(CardFlipPlay play) {
        PrizeType type = PrizeType.of(play.getPrizeType());
        int playNo = play.getPlayNo() == null ? 1 : play.getPlayNo();
        CustomerVoucher reward = play.getReward();
        if (type == PrizeType.MISS || reward == null) {
            return new Result(play.getPlayId(), playNo, play.getCardIndex(), PrizeType.MISS.code(), null, null, null,
                    null, null, play.getPlayedAt(), null);
        }
        Voucher voucher = reward.getVoucher();
        if (type == PrizeType.GIFT) {
            var gift = gifts.of(voucher).orElse(null);
            return new Result(play.getPlayId(), playNo, play.getCardIndex(), type.code(), voucher.getCode(), null,
                    voucher.getMinInvoiceValue(), gift == null ? "Quà tặng" : gift.name(),
                    gift == null ? null : gift.imageUrl(), play.getPlayedAt(), reward.getExpiresAt());
        }
        return new Result(play.getPlayId(), playNo, play.getCardIndex(), type.code(), voucher.getCode(),
                voucher.getDiscountValue(), voucher.getMinInvoiceValue(), null, null, play.getPlayedAt(),
                reward.getExpiresAt());
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock.withZone(ClockConfig.SHOP_ZONE)).truncatedTo(ChronoUnit.SECONDS);
    }
}
