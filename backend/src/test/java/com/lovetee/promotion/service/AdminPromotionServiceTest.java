package com.lovetee.promotion.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.product.entity.Product;
import com.lovetee.product.repository.ProductRepository;
import com.lovetee.product.service.ProductMapper;
import com.lovetee.promotion.dto.AdminPromotionResponse;
import com.lovetee.promotion.dto.PromotionUpsertRequest;
import com.lovetee.promotion.entity.Promotion;
import com.lovetee.promotion.repository.PromotionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class AdminPromotionServiceTest {

    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 10, 10, 0);

    private PromotionRepository promotions;
    private ProductRepository products;
    private ActivePromotions active;
    private AdminPromotionService service;

    @BeforeEach
    void setUp() {
        promotions = mock(PromotionRepository.class);
        products = mock(ProductRepository.class);
        active = mock(ActivePromotions.class);
        Product product = Product.builder().productId(1L).productName("Áo đôi").priceBase(BigDecimal.valueOf(300_000))
                .isActive(true).build();
        when(products.findAllById(any())).thenReturn(List.of(product));
        when(promotions.findOverlapping(any(), any(), any(), any())).thenReturn(List.of());
        when(promotions.saveAndFlush(any())).thenAnswer(call -> {
            Promotion promotion = call.getArgument(0);
            if (promotion.getPromotionId() == null) {
                promotion.setPromotionId(5);
            }
            return promotion;
        });
        service = new AdminPromotionService(promotions, products, mock(ProductMapper.class), active,
                mock(SecurityUtils.class), Clock.fixed(NOW.atZone(ZONE).toInstant(), ZONE));
    }

    private static PromotionUpsertRequest request(int percent, LocalDateTime start, LocalDateTime end) {
        PromotionUpsertRequest request = new PromotionUpsertRequest();
        request.setName("Sale cuối năm");
        request.setDiscountPercent(percent);
        request.setStartsAt(start);
        request.setEndsAt(end);
        request.setProductIds(List.of(1L));
        return request;
    }

    private static Promotion stored(LocalDateTime start, LocalDateTime end) {
        Promotion promotion = new Promotion();
        promotion.setPromotionId(9);
        promotion.setPromotionName("Đợt cũ");
        promotion.setDiscountPercent(20);
        promotion.setStartsAt(start);
        promotion.setEndsAt(end);
        promotion.setIsActive(true);
        promotion.setCreatedAt(NOW.minusDays(5));
        promotion.setProductIds(new LinkedHashSet<>(List.of(1L)));
        return promotion;
    }

    @Test
    void createsARunningCampaignWithItsDiscountedPrices() {
        AdminPromotionResponse created = service.create(request(20, NOW.minusHours(1), NOW.plusDays(3)));
        assertThat(created.code()).isEqualTo("KM000005");
        assertThat(created.state()).isEqualTo("running");
        assertThat(created.products()).singleElement()
                .satisfies(item -> assertThat(item.salePrice()).isEqualByComparingTo("240000"));
        verify(active).invalidate();
    }

    @Test
    void endMustFollowStartAndBeInTheFuture() {
        assertThatThrownBy(() -> service.create(request(20, NOW.plusDays(2), NOW.plusDays(1))))
                .isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> service.create(request(20, NOW.minusDays(3), NOW.minusDays(1))))
                .isInstanceOf(BadRequestException.class);
    }

    @Test
    void aProductCannotBeInTwoOverlappingEnabledCampaigns() {
        when(promotions.findOverlapping(any(), any(), any(), any()))
                .thenReturn(List.of(stored(NOW.minusDays(1), NOW.plusDays(1))));
        assertThatThrownBy(() -> service.create(request(10, NOW, NOW.plusDays(2))))
                .isInstanceOf(ConflictException.class).hasMessageContaining("KM000009");
        verify(promotions, never()).saveAndFlush(any());
    }

    @Test
    void aRunningCampaignKeepsItsPercentAndStartButMayBeExtended() {
        Promotion running = stored(NOW.minusDays(1), NOW.plusDays(1));
        when(promotions.findById(9)).thenReturn(Optional.of(running));
        assertThatThrownBy(() -> service.update(9, request(30, NOW.minusDays(1), NOW.plusDays(1))))
                .isInstanceOf(ConflictException.class).hasMessageContaining("phần trăm");
        AdminPromotionResponse extended = service.update(9, request(20, NOW.minusDays(1), NOW.plusDays(5)));
        assertThat(extended.endsAt()).isEqualTo(NOW.plusDays(5));
        assertThat(extended.percentLocked()).isTrue();
    }

    @Test
    void anEndedCampaignIsReadOnly() {
        when(promotions.findById(9)).thenReturn(Optional.of(stored(NOW.minusDays(5), NOW.minusDays(1))));
        assertThatThrownBy(() -> service.update(9, request(20, NOW.minusDays(5), NOW.plusDays(1))))
                .isInstanceOf(ConflictException.class);
        assertThatThrownBy(() -> service.setStatus(9, true)).isInstanceOf(ConflictException.class);
    }

    @Test
    void onlyAnUpcomingCampaignCanBeDeleted() {
        Promotion running = stored(NOW.minusDays(1), NOW.plusDays(1));
        when(promotions.findById(9)).thenReturn(Optional.of(running));
        assertThatThrownBy(() -> service.delete(9)).isInstanceOf(ConflictException.class);
        running.setStartsAt(NOW.plusDays(1));
        running.setEndsAt(NOW.plusDays(2));
        service.delete(9);
        verify(promotions).delete(running);
    }

    @Test
    void switchingOffShowsOffAndClearsTheCache() {
        when(promotions.findById(9)).thenReturn(Optional.of(stored(NOW.minusDays(1), NOW.plusDays(1))));
        assertThat(service.setStatus(9, false).state()).isEqualTo("off");
        verify(active).invalidate();
    }
}
