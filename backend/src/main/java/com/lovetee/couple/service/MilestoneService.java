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

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.*;

/**
 * Love-day milestones of a couple: grants reached milestones (checkAndGrant) and lets a member claim the reward
 * (voucher shared by the couple, couple points or a gift handled by the shop).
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
    private final Clock clock;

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
     * Creates an "achieved" reward for every active milestone the couple has reached and not received yet (also
     * milestones created later, so long couples catch up) and tells both members. The caller must hold the couple row
     * lock (CoupleRepository.findForUpdate), which serialises concurrent checks; UQ_couple_milestone_rewards is the
     * last guard. Pending or archived couples get nothing.
     */
    public List<CoupleMilestoneReward> checkAndGrant(Couple couple) {
        if (!CoupleStatus.ACTIVE.is(couple.getStatus())) {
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
        LocalDateTime now = LocalDateTime.now(clock);
        List<CoupleMilestoneReward> granted = new ArrayList<>();
        for (Milestone milestone : due) {
            granted.add(rewardRepository.save(CoupleMilestoneReward.builder()
                    .coupleId(couple.getCoupleId())
                    .milestone(milestone)
                    .status(MilestoneRewardStatus.ACHIEVED.getCode())
                    .achievedAt(now)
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
            throw new ConflictException("Cặp đôi chưa bắt đầu: người ấy cần chấp nhận lời mời trước");
        }
        List<CoupleMilestoneReward> granted = checkAndGrant(couple);
        return new CheckMilestonesResponse(couple.getCoupleId(), loveDayCalculator.loveDays(couple.getAnniversaryDate()),
                assembler.rewardResponses(granted));
    }

    /** Daily job: one couple per transaction so a failure does not stop the others. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public int grantForCouple(Integer coupleId) {
        return coupleRepository.findForUpdate(coupleId).map(this::checkAndGrant).map(List::size).orElse(0);
    }

    /**
     * POST /couple-milestone-rewards/{rewardId}/claim by the owner or the partner (404 for anyone else).
     * Locks the couple row first (same order as checkAndGrant and leaving a couple), then the reward row, so a double
     * click waits and gets 409 the second time.
     */
    public ClaimRewardResponse claim(Integer customerId, Integer rewardId) {
        Integer coupleId = rewardRepository.findCoupleIdOf(rewardId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phần thưởng"));
        Couple couple = coupleRepository.findForUpdate(coupleId)
                .filter(found -> found.hasMember(customerId))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phần thưởng"));
        CoupleMilestoneReward reward = rewardRepository.findForUpdate(rewardId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phần thưởng"));
        if (MilestoneRewardStatus.CLAIMED.is(reward.getStatus())) {
            throw new ConflictException("Phần thưởng này đã được nhận");
        }
        if (!MilestoneRewardStatus.ACHIEVED.is(reward.getStatus()) || !CoupleStatus.ACTIVE.is(couple.getStatus())) {
            throw new ConflictException("Phần thưởng đã hết hiệu lực vì cặp đôi không còn hoạt động");
        }

        Milestone milestone = reward.getMilestone();
        LocalDateTime now = LocalDateTime.now(clock);
        CustomerVoucher issued = null;
        Integer points = null;
        String message;
        switch (milestone.rewardTypeEnum()) {
            case VOUCHER -> {
                issued = voucherService.issueMilestoneVoucher(customerId, couple.getCoupleId(), milestone.getVoucherId(),
                        milestone.getMilestoneId(), milestone.getVoucherValidDays());
                reward.setCustomerVoucherId(issued.getCustomerVoucherId());
                message = "Bạn đã nhận voucher " + issued.getVoucher().getCode() + ", dùng chung cho cả hai";
            }
            case POINTS -> {
                if (milestone.getRewardPoints() == null || milestone.getRewardPoints() <= 0) {
                    throw new ConflictException("Phần thưởng tạm ngưng, vui lòng liên hệ shop");
                }
                points = milestone.getRewardPoints();
                couple.setSharedPoints((couple.getSharedPoints() == null ? 0 : couple.getSharedPoints()) + points);
                pointLogRepository.save(CouplePointLog.builder()
                        .coupleId(couple.getCoupleId())
                        .pointsChange(points)
                        .reason("Thưởng cột mốc " + milestone.getMilestoneName())
                        .build());
                message = "Cặp đôi được cộng " + points + " điểm chung";
            }
            case GIFT -> {
                notificationService.notifyStaff(NotificationType.SYSTEM,
                        "Couple " + displayName(couple) + " nhận quà " + milestone.getMilestoneName(),
                        "Cặp đôi #" + couple.getCoupleId() + " vừa nhận quà cột mốc " + milestone.getRequiredDays()
                                + " ngày. Vui lòng liên hệ để gửi quà.", null, null);
                message = "Shop sẽ liên hệ để gửi quà cho hai bạn";
            }
            default -> throw new IllegalStateException("Unknown reward type " + milestone.getRewardType());
        }
        reward.setStatus(MilestoneRewardStatus.CLAIMED.getCode());
        reward.setClaimedAt(now);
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
            String title = "Chúc mừng " + displayName(couple) + " đã đạt " + milestone.getMilestoneName() + "!";
            String content = "Bấm để nhận quà: " + assembler.summaryOf(milestone);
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
