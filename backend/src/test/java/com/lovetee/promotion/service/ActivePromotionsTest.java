package com.lovetee.promotion.service;

import com.lovetee.promotion.entity.Promotion;
import com.lovetee.promotion.repository.PromotionRepository;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.LinkedHashSet;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class ActivePromotionsTest {

    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 10, 10, 0);

    private static Promotion promotion(int id, int percent, Long... productIds) {
        Promotion promotion = new Promotion();
        promotion.setPromotionId(id);
        promotion.setPromotionName("P" + id);
        promotion.setDiscountPercent(percent);
        promotion.setStartsAt(NOW.minusDays(1));
        promotion.setEndsAt(NOW.plusDays(1));
        promotion.setProductIds(new LinkedHashSet<>(List.of(productIds)));
        return promotion;
    }

    @Test
    void biggestPercentWinsAndTheCacheIsReloadedAfterInvalidate() {
        PromotionRepository repository = mock(PromotionRepository.class);
        when(repository.findRunning(any())).thenReturn(List.of(promotion(1, 10, 1L, 2L), promotion(2, 25, 2L)));
        ActivePromotions active = new ActivePromotions(repository, Clock.fixed(NOW.atZone(ZONE).toInstant(), ZONE));

        assertThat(active.runningFor(1L)).get().extracting(r -> r.percent()).isEqualTo(10);
        assertThat(active.runningFor(2L)).get().extracting(r -> r.code()).isEqualTo("KM000002");
        assertThat(active.runningFor(3L)).isEmpty();
        verify(repository, times(1)).findRunning(any());

        active.invalidate();
        active.runningFor(1L);
        verify(repository, times(2)).findRunning(any());
    }
}
