package com.lovetee.couple.service;

import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.couple.dto.response.*;
import com.lovetee.couple.entity.*;
import com.lovetee.couple.repository.CoupleMilestoneRewardRepository;
import com.lovetee.couple.repository.CouplePointLogRepository;
import com.lovetee.couple.repository.CoupleRepository;
import com.lovetee.couple.repository.MilestoneRepository;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.notification.entity.NotificationRefType;
import com.lovetee.notification.entity.NotificationType;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.voucher.entity.CustomerVoucher;
import com.lovetee.voucher.entity.Voucher;
import com.lovetee.voucher.service.VoucherService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;

/**
 * Love-day milestones of a couple: grants reached milestones (checkAndGrant, rule B4) and lets a member claim the
 * reward once (rule B5): a voucher shared by the couple, couple points or a gift handed over by the shop.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class MilestoneService {

    private final MilestoneRepository milestoneRepository;
    private final CoupleMilestoneRewardRepository rewardRepository;
    private final CoupleRepository coupleRepository;
    private final CouplePointLogRepository pointLogRepository;
    private final VoucherService voucherService;
    private final NotificationService notificationService;
    private final CoupleViewAssembler assembler;
    private final LoveDayCalculator loveDayCalculator;

    /** GET /milestones: active milestones by number of days, with the reward text. */
    @Transactional(readOnly = true)
    public List<MilestoneResponse> listPublic() {
        List<Milestone> milestones = milestoneRepository.findByIsActiveTrueOrderByRequiredDaysAsc();
        Map<Integer, Voucher> vouchers = assembler.templateVouchers(milestones);
        return milestones.stream()
                .map(milestone -> new MilestoneResponse(milestone.getMilestoneId(), milestone.getMilestoneName(),
                        milestone.getRequiredDays(), milestone.getRewardType(),
                        RewardSummaries.of(milestone, vouchers.get(milestone.getVoucherId())), milestone.getDescription()))
                .toList();
    }

    /**
     * Creates an "achieved" reward for every active milestone the couple has reached (loveDays >= required_days) and
     * not received yet, also milestones created later, and tells both members. achieved_at follows anniversary_date.
     * Idempotent: the caller holds the couple row lock (CoupleRepository.findForUpdate), which serialises the page,
     * check-milestones and the every-minute job; UQ_couple_milestone_rewards is the last guard.
     */
    public List<CoupleMilestoneReward> checkAndGrant(Couple couple) {
        if (!CoupleStatus.ACTIVE.is(couple.getStatus()) || couple.getAnniversaryDate() == null) {
            return List.of();
        }
        long loveDays = loveDayCalculator.loveDays(couple.getAnniversaryDate());
        Set<Integer> received = new HashSet<>(rewardRepository.findMilestoneIdsOfCouple(couple.getCoupleId()));
        List<Milestone> due = milestoneRepository.findByIsActiveTrueOrderByRequiredDaysAsc().stream()
                .filter(milestone -> milestone.getRequiredDays() <= loveDays)
                .filter(milestone -> !received.contains(milestone.getMilestoneId()))
                .toList();
        if (due.isEmpty()) {
            return List.of();
        }
        List<CoupleMilestoneReward> granted = new ArrayList<>();
        for (Milestone milestone : due) {
            granted.add(rewardRepository.save(CoupleMilestoneReward.builder()
                    .coupleId(couple.getCoupleId())
                    .milestone(milestone)
                    .status(MilestoneRewardStatus.ACHIEVED.getCode())
                    .achievedAt(LoveDayCalculator.reachedAt(couple.getAnniversaryDate(), milestone.getRequiredDays()))
                    .build()));
        }
        notifyReached(couple, granted);
        log.info("Couple {} reached {} milestone(s)", couple.getCoupleId(), granted.size());
        return granted;
    }

    /** POST /couples/{coupleId}/check-milestones (member of an active couple, 404 otherwise). */
    public CheckMilestonesResponse checkForCustomer(Integer customerId, Integer coupleId) {
        Couple couple = coupleRepository.findForUpdate(coupleId)
                .filter(found -> found.hasMember(customerId))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy cặp đôi"));
        if (!CoupleStatus.ACTIVE.is(couple.getStatus())) {
            throw new ConflictException("Cặp đôi chưa bắt đầu hoặc đã kết thúc");
        }
        List<CoupleMilestoneReward> granted = checkAndGrant(couple);
        LocalDateTime now = loveDayCalculator.now();
        return new CheckMilestonesResponse(couple.getCoupleId(), LoveDayCalculator.loveDays(couple.getAnniversaryDate(), now),
                assembler.rewardResponses(granted), now);
    }

    /** Every-minute job: one couple per transaction so a failure does not stop the others. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public int grantForCouple(Integer coupleId) {
        return coupleRepository.findForUpdate(coupleId).map(this::checkAndGrant).map(List::size).orElse(0);
    }

    /**
     * POST /couple-milestone-rewards/{rewardId}/claim by either member (404 for anyone else), once: the reward row is
     * switched with UPDATE ... WHERE status = 'achieved' and the affected row count decides, so a double click or both
     * members at the same moment get 409. The couple row is locked first, in the same order as the other writers.
     * Unclaimed rewards have no deadline while the couple is together; a voucher is valid 30 days from claiming.
     */
    public ClaimRewardResponse claim(Integer customerId, Integer rewardId) {
        Integer coupleId = rewardRepository.findCoupleIdOf(rewardId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phần thưởng"));
        Couple couple = coupleRepository.findForUpdate(coupleId)
                .filter(found -> found.hasMember(customerId))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phần thưởng"));
        if (!CoupleStatus.ACTIVE.is(couple.getStatus())) {
            throw new ConflictException("Phần thưởng đã hết hiệu lực vì cặp đôi không còn hoạt động");
        }
        LocalDateTime now = loveDayCalculator.now();
        if (rewardRepository.claimIfAchieved(rewardId, now) == 0) {
            String status = rewardRepository.findById(rewardId).map(CoupleMilestoneReward::getStatus).orElse("");
            throw new ConflictException(MilestoneRewardStatus.CLAIMED.is(status)
                    ? "Phần thưởng này đã được nhận" : "Phần thưởng đã hết hiệu lực");
        }
        // loaded after the UPDATE, so it already reads status = claimed and claimed_at = now
        CoupleMilestoneReward reward = rewardRepository.findById(rewardId).orElseThrow();
        Milestone milestone = reward.getMilestone();
        CustomerVoucher issued = null;
        Integer points = null;
        String message;
        switch (milestone.rewardTypeEnum()) {
            case VOUCHER -> {
                issued = voucherService.issueMilestoneVoucher(customerId, couple.getCoupleId(), milestone.getVoucherId(),
                        milestone.getMilestoneId());
                reward.setCustomerVoucherId(issued.getCustomerVoucherId());
                message = "Bạn đã nhận voucher " + issued.getVoucher().getCode() + ", dùng chung cho cả hai";
            }
            case POINTS -> {
                if (milestone.getRewardPoints() == null || milestone.getRewardPoints() <= 0) {
                    throw new ConflictException("Phần thưởng tạm ngưng, vui lòng liên hệ shop");
                }
                points = milestone.getRewardPoints();
                // same transaction: shared_points always equals the sum of couple_point_logs
                couple.setSharedPoints((couple.getSharedPoints() == null ? 0 : couple.getSharedPoints()) + points);
                pointLogRepository.save(CouplePointLog.builder()
                        .coupleId(couple.getCoupleId())
                        .pointsChange(points)
                        .reason("Thưởng cột mốc " + milestone.getMilestoneName())
                        .createdAt(now)
                        .build());
                message = "Cặp đôi được cộng " + points + " điểm chung";
            }
            case GIFT -> {
                notificationService.notifyStaff(NotificationType.SYSTEM,
                        "Couple " + displayName(couple) + " nhận quà " + milestone.getMilestoneName(),
                        "Cặp đôi #" + couple.getCoupleId() + " vừa nhận quà cột mốc " + milestone.getRequiredDays()
                                + " ngày. Xem mục Quà cần trao để liên hệ và trao quà.", null, null);
                message = "Shop sẽ liên hệ và trao quà cho hai bạn";
            }
            default -> throw new IllegalStateException("Unknown reward type " + milestone.getRewardType());
        }
        notifyPartnerOfClaim(couple, customerId, milestone, issued);

        return new ClaimRewardResponse(assembler.rewardResponse(reward),
                issued == null ? null : CoupleViewAssembler.rewardVoucher(issued, now), points,
                couple.getSharedPoints(), message);
    }

    private void notifyReached(Couple couple, List<CoupleMilestoneReward> granted) {
        Map<Long, CustomerProfile> members = assembler.profilesOf(
                Arrays.asList(couple.getOwnerCustomerId(), couple.getPartnerCustomerId()));
        for (CoupleMilestoneReward reward : granted) {
            Milestone milestone = reward.getMilestone();
            String title = "Hai bạn vừa đạt mốc " + milestone.getRequiredDays() + " ngày yêu!";
            String content = "Chúc mừng " + displayName(couple) + "! Vào Love Day để nhận quà: "
                    + assembler.summaryOf(milestone);
            for (CustomerProfile member : members.values()) {
                notificationService.notify(member.getAccountId(), NotificationType.MILESTONE_REWARD, title, content,
                        null, null);
            }
        }
    }

    private void notifyPartnerOfClaim(Couple couple, Integer claimerId, Milestone milestone, CustomerVoucher issued) {
        Integer otherId = couple.otherMember(claimerId);
        if (otherId == null) {
            return;
        }
        Map<Long, CustomerProfile> profiles = assembler.profilesOf(List.of(claimerId, otherId));
        CustomerProfile claimer = profiles.get(claimerId.longValue());
        CustomerProfile other = profiles.get(otherId.longValue());
        if (other == null) {
            return;
        }
        String who = claimer == null ? "Người ấy" : claimer.getFullName();
        String content = issued == null ? assembler.summaryOf(milestone)
                : "Voucher " + issued.getVoucher().getCode() + " dùng chung cho cả hai, xem trong Ví voucher";
        notificationService.notify(other.getAccountId(), NotificationType.MILESTONE_REWARD,
                who + " đã nhận quà " + milestone.getMilestoneName(), content,
                issued == null ? null : NotificationRefType.CUSTOMER_VOUCHER,
                issued == null ? null : issued.getCustomerVoucherId().longValue());
    }

    private static String displayName(Couple couple) {
        return couple.getCoupleName() == null || couple.getCoupleName().isBlank() ? "hai bạn" : couple.getCoupleName();
    }
}
