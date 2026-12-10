package com.lovetee.promotion.service;

import com.lovetee.product.service.PromotionLookup;
import com.lovetee.promotion.entity.Promotion;
import com.lovetee.promotion.repository.PromotionRepository;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

/**
 * Campaigns running now, per product, for {@link com.lovetee.product.service.ProductPricing}. All running campaigns are
 * read in one query and kept for at most {@link #TTL_SECONDS} seconds (never past the next start or end of one of
 * them); saving a campaign calls {@link #invalidate()}. A product in two campaigns gets the bigger percentage.
 */
@Component
public class ActivePromotions implements PromotionLookup {

    static final long TTL_SECONDS = 30;

    private final PromotionRepository promotionRepository;
    private final Clock clock;

    private record Snapshot(Map<Long, RunningPromotion> byProduct, LocalDateTime validUntil) {
    }

    private volatile Snapshot snapshot;

    public ActivePromotions(PromotionRepository promotionRepository, Clock clock) {
        this.promotionRepository = promotionRepository;
        this.clock = clock;
    }

    @Override
    public Optional<RunningPromotion> runningFor(Long productId) {
        if (productId == null) {
            return Optional.empty();
        }
        return Optional.ofNullable(current().byProduct().get(productId));
    }

    /** Forget the cached campaigns (a campaign was created, changed, switched or deleted). */
    public void invalidate() {
        snapshot = null;
    }

    private Snapshot current() {
        LocalDateTime now = LocalDateTime.now(clock);
        Snapshot cached = snapshot;
        if (cached != null && now.isBefore(cached.validUntil())) {
            return cached;
        }
        Map<Long, RunningPromotion> byProduct = new HashMap<>();
        LocalDateTime validUntil = now.plusSeconds(TTL_SECONDS);
        for (Promotion promotion : promotionRepository.findRunning(now)) {
            RunningPromotion running = new RunningPromotion(promotion.getPromotionId(), promotion.code(),
                    promotion.getPromotionName(), promotion.getDiscountPercent(), promotion.getEndsAt());
            for (Long productId : promotion.getProductIds()) {
                byProduct.merge(productId, running, (a, b) -> Comparator.comparingInt(RunningPromotion::percent)
                        .compare(a, b) >= 0 ? a : b);
            }
            if (promotion.getEndsAt().isBefore(validUntil)) {
                validUntil = promotion.getEndsAt();
            }
        }
        Snapshot fresh = new Snapshot(Map.copyOf(byProduct), validUntil);
        snapshot = fresh;
        return fresh;
    }
}
