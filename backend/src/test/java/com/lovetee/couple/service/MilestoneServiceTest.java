package com.lovetee.couple.service;

import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.couple.entity.Couple;
import com.lovetee.couple.entity.CoupleMilestoneReward;
import com.lovetee.couple.entity.CouplePointLog;
import com.lovetee.couple.entity.Milestone;
import com.lovetee.couple.repository.CoupleMilestoneRewardRepository;
import com.lovetee.couple.repository.CouplePointLogRepository;
import com.lovetee.couple.repository.CoupleRepository;
import com.lovetee.couple.repository.MilestoneRepository;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.notification.entity.NotificationType;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.voucher.entity.CustomerVoucher;
import com.lovetee.voucher.entity.Voucher;
import com.lovetee.voucher.service.VoucherService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** checkAndGrant (no duplicates, catching up, achieved_at) and claim (once via a conditional update, members only). */
class MilestoneServiceTest {

    private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final LocalDateTime NOW = LocalDateTime.of(2026, 10, 7, 12, 0, 0);

    private MilestoneRepository milestoneRepository;
    private CoupleMilestoneRewardRepository rewardRepository;
    private CoupleRepository coupleRepository;
    private CouplePointLogRepository pointLogRepository;
    private VoucherService voucherService;
    private NotificationService notificationService;
    private MilestoneService service;

    private final Milestone day100 = milestone(1, 100, "voucher");
    private final Milestone day200 = milestone(2, 200, "points");
    private final Milestone day365 = milestone(3, 365, "voucher");
    private final Milestone day500 = milestone(4, 500, "voucher");

    @BeforeEach
    void setUp() {
        milestoneRepository = mock(MilestoneRepository.class);
        rewardRepository = mock(CoupleMilestoneRewardRepository.class);
        coupleRepository = mock(CoupleRepository.class);
        pointLogRepository = mock(CouplePointLogRepository.class);
        voucherService = mock(VoucherService.class);
        notificationService = mock(NotificationService.class);
        CoupleViewAssembler assembler = mock(CoupleViewAssembler.class);
        when(assembler.summaryOf(any())).thenReturn("Voucher giảm 10%");
        when(assembler.profilesOf(any())).thenReturn(Map.of(
                10L, profile(10L, 100, "Anh"), 11L, profile(11L, 101, "Hiền")));
        when(rewardRepository.save(any(CoupleMilestoneReward.class))).thenAnswer(call -> call.getArgument(0));
        when(milestoneRepository.findByIsActiveTrueOrderByRequiredDaysAsc()).thenReturn(List.of(day100, day200, day365, day500));
        Clock clock = Clock.fixed(NOW.atZone(VN).toInstant(), VN);
        service = new MilestoneService(milestoneRepository, rewardRepository, coupleRepository, pointLogRepository,
                voucherService, notificationService, assembler, new LoveDayCalculator(clock));
    }

    private static Milestone milestone(int id, int days, String type) {
        return Milestone.builder().milestoneId(id).milestoneName(days + " ngày").requiredDays(days).rewardType(type)
                .voucherId("voucher".equals(type) ? 50 + id : null)
                .rewardPoints("points".equals(type) ? 200 : null).isActive(true).build();
    }

    private static CustomerProfile profile(long id, int accountId, String name) {
        CustomerProfile profile = new CustomerProfile();
        profile.setCustomerId(id);
        profile.setAccountId(accountId);
        profile.setFullName(name);
        return profile;
    }

    /** Couple of customers 10 and 11 paired the given number of days (and 3 minutes) ago. */
    private static Couple couple(long loveDays) {
        LocalDateTime pairedAt = NOW.minusDays(loveDays).minusMinutes(3);
        return Couple.builder().coupleId(5).ownerCustomerId(10).partnerCustomerId(11).coupleName("Anh & Hiền")
                .anniversaryDate(pairedAt.toLocalDate()).pairedAt(pairedAt).sharedPoints(0).status("active").build();
    }

    // ------------------------------------------------------------------ checkAndGrant

    @Test
    void grantsEveryReachedMilestoneAtOnceAndTellsBothMembers() {
        when(rewardRepository.findMilestoneIdsOfCouple(5)).thenReturn(List.of());

        List<CoupleMilestoneReward> granted = service.checkAndGrant(couple(400));

        assertThat(granted).extracting(reward -> reward.getMilestone().getRequiredDays()).containsExactly(100, 200, 365);
        assertThat(granted).allMatch(reward -> "achieved".equals(reward.getStatus()));
        verify(notificationService, times(6)).notify(anyInt(), eq(NotificationType.MILESTONE_REWARD), anyString(),
                anyString(), isNull(), isNull());
    }

    @Test
    void achievedAtIsPairedAtPlusTheRequiredDays() {
        when(rewardRepository.findMilestoneIdsOfCouple(5)).thenReturn(List.of());
        Couple couple = couple(400);

        List<CoupleMilestoneReward> granted = service.checkAndGrant(couple);

        assertThat(granted.get(0).getAchievedAt()).isEqualTo(couple.getPairedAt().plusDays(100));
        assertThat(granted.get(2).getAchievedAt()).isEqualTo(couple.getPairedAt().plusDays(365));
    }

    @Test
    void theMilestoneIsReachedOnlyAfterTheFullDay() {
        when(rewardRepository.findMilestoneIdsOfCouple(5)).thenReturn(List.of());
        Couple almost = couple(99);
        almost.setPairedAt(NOW.minusDays(100).plusSeconds(1));
        assertThat(service.checkAndGrant(almost)).isEmpty();
        almost.setPairedAt(NOW.minusDays(100));
        assertThat(service.checkAndGrant(almost)).extracting(reward -> reward.getMilestone().getRequiredDays())
                .containsExactly(100);
    }

    @Test
    void doesNotGrantTheSameMilestoneTwice() {
        when(rewardRepository.findMilestoneIdsOfCouple(5)).thenReturn(List.of(1, 2, 3));
        assertThat(service.checkAndGrant(couple(400))).isEmpty();
        verify(rewardRepository, never()).save(any());
    }

    @Test
    void milestoneCreatedLaterIsCaughtUp() {
        when(rewardRepository.findMilestoneIdsOfCouple(5)).thenReturn(List.of(1, 3));
        assertThat(service.checkAndGrant(couple(400))).extracting(reward -> reward.getMilestone().getMilestoneId())
                .containsExactly(2);
    }

    @Test
    void pendingCoupleGetsNothing() {
        Couple pending = couple(400);
        pending.setStatus("pending");
        assertThat(service.checkAndGrant(pending)).isEmpty();
        verifyNoInteractions(rewardRepository);
    }

    // ------------------------------------------------------------------ claim

    /** The conditional UPDATE switches only an "achieved" reward. */
    private CoupleMilestoneReward reward(Milestone milestone, String status) {
        CoupleMilestoneReward reward = CoupleMilestoneReward.builder().rewardId(70).coupleId(5).milestone(milestone)
                .status(status).achievedAt(NOW.minusDays(1)).build();
        when(rewardRepository.findCoupleIdOf(70)).thenReturn(Optional.of(5));
        when(rewardRepository.findById(70)).thenReturn(Optional.of(reward));
        when(rewardRepository.claimIfAchieved(eq(70), any())).thenAnswer(call -> {
            if (!"achieved".equals(reward.getStatus())) {
                return 0;
            }
            reward.setStatus("claimed");
            reward.setClaimedAt(call.getArgument(1));
            return 1;
        });
        return reward;
    }

    @Test
    void claimingAVoucherIssuesItToTheClaimer() {
        CoupleMilestoneReward reward = reward(day365, "achieved");
        when(coupleRepository.findForUpdate(5)).thenReturn(Optional.of(couple(400)));
        Voucher voucher = new Voucher();
        voucher.setCode("LOVE365");
        voucher.setTitle("Quà 1 năm yêu");
        voucher.setDiscountType("percent");
        voucher.setDiscountValue(BigDecimal.TEN);
        CustomerVoucher issued = new CustomerVoucher();
        issued.setCustomerVoucherId(9);
        issued.setVoucher(voucher);
        when(voucherService.issueMilestoneVoucher(11, 5, 53, 3)).thenReturn(issued);

        service.claim(11, 70);

        assertThat(reward.getStatus()).isEqualTo("claimed");
        assertThat(reward.getClaimedAt()).isEqualTo(NOW);
        assertThat(reward.getCustomerVoucherId()).isEqualTo(9);
    }

    @Test
    void claimingTwiceIsRefused() {
        reward(day365, "claimed");
        when(coupleRepository.findForUpdate(5)).thenReturn(Optional.of(couple(400)));
        assertThatThrownBy(() -> service.claim(10, 70)).isInstanceOf(ConflictException.class)
                .hasMessage("Phần thưởng này đã được nhận");
        verifyNoInteractions(voucherService);
    }

    @Test
    void bothMembersClaimingTogetherGetsOneReward() {
        reward(day200, "achieved");
        Couple couple = couple(400);
        when(coupleRepository.findForUpdate(5)).thenReturn(Optional.of(couple));

        service.claim(10, 70);
        assertThatThrownBy(() -> service.claim(11, 70)).isInstanceOf(ConflictException.class);

        assertThat(couple.getSharedPoints()).isEqualTo(200);
        verify(pointLogRepository, times(1)).save(any());
    }

    @Test
    void anotherCoupleCannotClaim() {
        reward(day365, "achieved");
        when(coupleRepository.findForUpdate(5)).thenReturn(Optional.of(couple(400)));
        assertThatThrownBy(() -> service.claim(42, 70)).isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void claimingPointsAddsThemToTheCoupleAndLogsIt() {
        reward(day200, "achieved");
        Couple couple = couple(400);
        when(coupleRepository.findForUpdate(5)).thenReturn(Optional.of(couple));

        service.claim(10, 70);

        assertThat(couple.getSharedPoints()).isEqualTo(200);
        ArgumentCaptor<CouplePointLog> log = ArgumentCaptor.forClass(CouplePointLog.class);
        verify(pointLogRepository).save(log.capture());
        assertThat(log.getValue().getPointsChange()).isEqualTo(200);
        assertThat(log.getValue().getReason()).isEqualTo("Thưởng cột mốc 200 ngày");
        assertThat(log.getValue().getCreatedAt()).isEqualTo(NOW);
    }

    @Test
    void rewardOfACoupleThatBrokeUpCannotBeClaimed() {
        reward(day365, "expired");
        Couple archived = couple(400);
        archived.setStatus("archived");
        when(coupleRepository.findForUpdate(5)).thenReturn(Optional.of(archived));
        assertThatThrownBy(() -> service.claim(10, 70)).isInstanceOf(ConflictException.class);
        verify(rewardRepository, never()).claimIfAchieved(anyInt(), any());
    }
}
