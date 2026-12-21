package com.lovetee.couple.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.couple.entity.Couple;
import com.lovetee.couple.entity.CoupleMilestoneReward;
import com.lovetee.couple.entity.Milestone;
import com.lovetee.couple.repository.CoupleInsightQuery;
import com.lovetee.couple.repository.CoupleMilestoneRewardRepository;
import com.lovetee.couple.repository.CouplePointLogRepository;
import com.lovetee.couple.repository.CoupleRepository;
import com.lovetee.couple.repository.MilestoneRepository;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.customer.repository.CustomerQuery;
import com.lovetee.voucher.repository.CustomerVoucherRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Admin moves the start of a couple's love-day counter: also more than a year back, never below a milestone reached. */
class AdminCoupleLoveStartTest {

    private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 22, 10, 0, 0);

    private CoupleRepository coupleRepository;
    private CoupleMilestoneRewardRepository rewardRepository;
    private MilestoneService milestoneService;
    private AdminCoupleService service;
    private Couple couple;

    @BeforeEach
    void setUp() {
        coupleRepository = mock(CoupleRepository.class);
        rewardRepository = mock(CoupleMilestoneRewardRepository.class);
        milestoneService = mock(MilestoneService.class);
        CoupleInsightQuery insightQuery = mock(CoupleInsightQuery.class);
        when(insightQuery.totals(any(), any())).thenReturn(new Object[]{0L, BigDecimal.ZERO});
        LoveDayCalculator calculator = new LoveDayCalculator(Clock.fixed(NOW.atZone(VN).toInstant(), VN));
        service = new AdminCoupleService(coupleRepository, rewardRepository, mock(CouplePointLogRepository.class),
                mock(CustomerVoucherRepository.class), mock(CustomerProfileRepository.class), mock(CoupleViewAssembler.class),
                calculator, insightQuery, mock(MilestoneRepository.class), mock(CustomerQuery.class), milestoneService);
        couple = Couple.builder().coupleId(5).ownerCustomerId(10).partnerCustomerId(11).coupleName("Thư & Huy")
                .status("active").pairedAt(NOW.minusDays(3)).anniversaryDate(NOW.toLocalDate().minusDays(3)).build();
        when(coupleRepository.findForUpdate(5)).thenReturn(Optional.of(couple));
        when(coupleRepository.findById(5)).thenReturn(Optional.of(couple));
    }

    @Test
    void theCounterMovesMoreThanAYearBackAndReachedMilestonesAreGranted() {
        LocalDate start = LocalDate.of(2025, 6, 1);

        service.changeLoveStart(5, start);

        assertThat(couple.getPairedAt()).isEqualTo(start.atStartOfDay());
        assertThat(couple.getAnniversaryDate()).isEqualTo(start);
        assertThat(LoveDayCalculator.loveDays(couple.getPairedAt(), NOW)).isGreaterThan(365);
        verify(coupleRepository).saveAndFlush(couple);
        verify(milestoneService).checkAndGrant(couple);
    }

    @Test
    void milestonesAlreadyReceivedAreDatedFromTheNewStart() {
        Milestone day100 = Milestone.builder().milestoneId(1).requiredDays(100).build();
        CoupleMilestoneReward reward = CoupleMilestoneReward.builder().coupleId(5).milestone(day100)
                .achievedAt(LocalDateTime.of(2026, 12, 19, 19, 45, 30)).build();
        when(rewardRepository.findByCoupleIdWithMilestone(5)).thenReturn(List.of(reward));

        service.changeLoveStart(5, LocalDate.of(2025, 6, 1));

        assertThat(reward.getAchievedAt()).isEqualTo(LocalDateTime.of(2025, 9, 9, 0, 0));
    }

    @Test
    void theCounterCannotGoBelowAMilestoneAlreadyReached() {
        Milestone day365 = Milestone.builder().milestoneId(3).requiredDays(365).build();
        when(rewardRepository.findByCoupleIdWithMilestone(5))
                .thenReturn(List.of(CoupleMilestoneReward.builder().coupleId(5).milestone(day365).build()));

        assertThatThrownBy(() -> service.changeLoveStart(5, NOW.toLocalDate().minusDays(100)))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("365 ngày");
        verify(milestoneService, never()).checkAndGrant(any());
    }

    @Test
    void onlyAnActiveCoupleAndARealDate() {
        assertThatThrownBy(() -> service.changeLoveStart(5, LocalDate.of(1900, 1, 1)))
                .isInstanceOf(BadRequestException.class);
        couple.setStatus("archived");
        assertThatThrownBy(() -> service.changeLoveStart(5, LocalDate.of(2024, 1, 1)))
                .isInstanceOf(ConflictException.class);
    }
}
