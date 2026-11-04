package com.lovetee.couple.service;

import com.lovetee.couple.dto.response.*;
import com.lovetee.couple.entity.Couple;
import com.lovetee.couple.entity.CoupleMilestoneReward;
import com.lovetee.couple.entity.CoupleStatus;
import com.lovetee.couple.entity.Milestone;
import com.lovetee.couple.repository.CoupleMilestoneRewardRepository;
import com.lovetee.couple.repository.MilestoneRepository;
import com.lovetee.common.util.Masking;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.voucher.entity.CustomerVoucher;
import com.lovetee.voucher.entity.CustomerVoucherStatus;
import com.lovetee.voucher.entity.Voucher;
import com.lovetee.voucher.repository.CustomerVoucherRepository;
import com.lovetee.voucher.repository.VoucherRepository;
import com.lovetee.voucher.service.VoucherDiscountCalculator;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.time.LocalDate;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/** Builds the couple views (my couple, rewards, timeline) with one query per related table (no N+1). */
@Component
@RequiredArgsConstructor
public class CoupleViewAssembler {

    private final CustomerProfileRepository customerProfileRepository;
    private final MilestoneRepository milestoneRepository;
    private final CoupleMilestoneRewardRepository rewardRepository;
    private final VoucherRepository voucherRepository;
    private final CustomerVoucherRepository customerVoucherRepository;
    private final LoveDayCalculator loveDayCalculator;

    /**
     * The invitation as its owner sees it: by ID LoveTee the invited ID and masked name; an old invitation by phone
     * only the phone that was typed (never whether it belongs to someone).
     */
    private CoupleInvitationInfoResponse invitationInfo(Couple couple) {
        if (couple.getInvitedPhone() != null || couple.getInvitedCustomerId() == null) {
            return new CoupleInvitationInfoResponse(couple.getInvitedPhone(), null, null, couple.getCreatedAt(),
                    couple.getInviteExpiresAt());
        }
        CustomerProfile invited = customerProfileRepository.findById(couple.getInvitedCustomerId().longValue()).orElse(null);
        return new CoupleInvitationInfoResponse(null, invited == null ? null : invited.getLoveId(),
                invited == null ? null : Masking.personName(invited.getFullName()), couple.getCreatedAt(),
                couple.getInviteExpiresAt());
    }

    /** GET /me/couple for the viewer. A pending couple shows its invitation only (no counter, points or milestones). */
    public MyCoupleResponse myCouple(Couple couple, Integer viewerCustomerId) {
        LocalDateTime now = loveDayCalculator.now();
        Map<Long, CustomerProfile> profiles = profilesOf(Arrays.asList(couple.getOwnerCustomerId(), couple.getPartnerCustomerId()));
        CoupleMemberResponse owner = member(couple.getOwnerCustomerId(), profiles);
        CoupleMemberResponse partner = member(couple.getPartnerCustomerId(), profiles);
        boolean isOwner = Objects.equals(couple.getOwnerCustomerId(), viewerCustomerId);

        if (!CoupleStatus.ACTIVE.is(couple.getStatus())) {
            CoupleInvitationInfoResponse invitation = CoupleStatus.PENDING.is(couple.getStatus()) && isOwner
                    ? invitationInfo(couple) : null;
            return new MyCoupleResponse(couple.getCoupleId(), couple.getCoupleName(), couple.getStatus(), isOwner,
                    couple.getCreatedAt(), null, couple.getAnniversaryDate(), couple.getCouplePhotoUrl(), null, null,
                    owner, partner, invitation, null, List.of(), List.of(), now);
        }

        long loveDays = LoveDayCalculator.loveDays(couple.getAnniversaryDate(), now);
        List<CoupleRewardResponse> rewards = rewardResponses(rewardRepository.findByCoupleIdWithMilestone(couple.getCoupleId()));
        List<Milestone> active = milestoneRepository.findByIsActiveTrueOrderByRequiredDaysAsc();
        Map<Integer, Voucher> vouchers = templateVouchers(active);

        Map<Integer, CoupleRewardResponse> rewardByMilestone = rewards.stream()
                .collect(Collectors.toMap(CoupleRewardResponse::milestoneId, Function.identity(), (first, second) -> first));
        List<MilestoneTimelineItemResponse> timeline = new ArrayList<>();
        for (Milestone milestone : active) {
            CoupleRewardResponse reward = rewardByMilestone.remove(milestone.getMilestoneId());
            long daysLeft = Math.max(0, milestone.getRequiredDays() - loveDays);
            timeline.add(new MilestoneTimelineItemResponse(milestone.getMilestoneId(), milestone.getMilestoneName(),
                    milestone.getRequiredDays(), milestone.getRewardType(),
                    RewardSummaries.of(milestone, vouchers.get(milestone.getVoucherId())), milestone.getDescription(),
                    reward == null ? "locked" : reward.status(), reward == null ? daysLeft : null, reward));
        }
        // rewards of milestones switched off later are still shown (and can still be claimed)
        for (CoupleRewardResponse reward : rewardByMilestone.values()) {
            timeline.add(new MilestoneTimelineItemResponse(reward.milestoneId(), reward.milestoneName(),
                    reward.requiredDays(), reward.rewardType(), reward.rewardSummary(), null, reward.status(), null, reward));
        }
        timeline.sort(Comparator.comparing(MilestoneTimelineItemResponse::requiredDays));

        return new MyCoupleResponse(couple.getCoupleId(), couple.getCoupleName(), couple.getStatus(), isOwner,
                couple.getCreatedAt(), couple.getPairedAt(), couple.getAnniversaryDate(), couple.getCouplePhotoUrl(), loveDays,
                couple.getSharedPoints(), owner, partner, null,
                nextMilestone(active, vouchers, couple.getAnniversaryDate(), loveDays), rewards, timeline, now);
    }

    /** First active milestone above loveDays; progress counted from the previous active milestone (or day 0). */
    private static NextMilestoneResponse nextMilestone(List<Milestone> active, Map<Integer, Voucher> vouchers,
                                                       LocalDate anniversaryDate, long loveDays) {
        int previousDays = 0;
        for (Milestone milestone : active) {
            if (milestone.getRequiredDays() <= loveDays) {
                previousDays = milestone.getRequiredDays();
                continue;
            }
            long span = Math.max(1, milestone.getRequiredDays() - previousDays);
            int percent = (int) Math.min(100, Math.max(0, (loveDays - previousDays) * 100 / span));
            return new NextMilestoneResponse(milestone.getMilestoneId(), milestone.getMilestoneName(),
                    milestone.getRequiredDays(), milestone.getRequiredDays() - loveDays,
                    LoveDayCalculator.reachedAt(anniversaryDate, milestone.getRequiredDays()),
                    RewardSummaries.of(milestone, vouchers.get(milestone.getVoucherId())), percent);
        }
        return null;
    }

    public List<CoupleRewardResponse> rewardResponses(List<CoupleMilestoneReward> rewards) {
        if (rewards.isEmpty()) {
            return List.of();
        }
        List<Milestone> milestones = rewards.stream().map(CoupleMilestoneReward::getMilestone).toList();
        Map<Integer, Voucher> vouchers = templateVouchers(milestones);
        Set<Integer> customerVoucherIds = rewards.stream().map(CoupleMilestoneReward::getCustomerVoucherId)
                .filter(Objects::nonNull).collect(Collectors.toSet());
        Map<Integer, CustomerVoucher> issued = customerVoucherIds.isEmpty() ? Map.of()
                : customerVoucherRepository.findAllById(customerVoucherIds).stream()
                .collect(Collectors.toMap(CustomerVoucher::getCustomerVoucherId, Function.identity()));
        LocalDateTime now = loveDayCalculator.now();
        return rewards.stream().map(reward -> {
            Milestone milestone = reward.getMilestone();
            CustomerVoucher customerVoucher = reward.getCustomerVoucherId() == null ? null
                    : issued.get(reward.getCustomerVoucherId());
            return new CoupleRewardResponse(reward.getRewardId(), milestone.getMilestoneId(),
                    milestone.getMilestoneName(), milestone.getRequiredDays(), milestone.getRewardType(),
                    RewardSummaries.of(milestone, vouchers.get(milestone.getVoucherId())), reward.getStatus(),
                    reward.getAchievedAt(), reward.getClaimedAt(), reward.getFulfilledAt(),
                    customerVoucher == null ? null : rewardVoucher(customerVoucher, now),
                    milestone.getRewardPoints());
        }).toList();
    }

    public CoupleRewardResponse rewardResponse(CoupleMilestoneReward reward) {
        return rewardResponses(List.of(reward)).get(0);
    }

    public static RewardVoucherResponse rewardVoucher(CustomerVoucher customerVoucher, LocalDateTime now) {
        Voucher voucher = customerVoucher.getVoucher();
        String status = CustomerVoucherStatus.AVAILABLE.is(customerVoucher.getStatus())
                && customerVoucher.getExpiresAt() != null && !customerVoucher.getExpiresAt().isAfter(now)
                ? CustomerVoucherStatus.EXPIRED.getCode() : customerVoucher.getStatus();
        return new RewardVoucherResponse(customerVoucher.getCustomerVoucherId(), voucher.getCode(), voucher.getTitle(),
                VoucherDiscountCalculator.customerText(voucher), status, customerVoucher.getExpiresAt());
    }

    public String summaryOf(Milestone milestone) {
        return RewardSummaries.of(milestone, templateVouchers(List.of(milestone)).get(milestone.getVoucherId()));
    }

    /** Template vouchers of the milestones by voucher id. */
    public Map<Integer, Voucher> templateVouchers(Collection<Milestone> milestones) {
        Set<Integer> ids = milestones.stream().map(Milestone::getVoucherId).filter(Objects::nonNull)
                .collect(Collectors.toSet());
        if (ids.isEmpty()) {
            return new HashMap<>();
        }
        return voucherRepository.findAllById(ids).stream()
                .collect(Collectors.toMap(Voucher::getVoucherId, Function.identity()));
    }

    public Map<Long, CustomerProfile> profilesOf(Collection<Integer> customerIds) {
        Set<Long> ids = customerIds.stream().filter(Objects::nonNull).map(Integer::longValue).collect(Collectors.toSet());
        if (ids.isEmpty()) {
            return new HashMap<>();
        }
        return customerProfileRepository.findAllById(ids).stream()
                .collect(Collectors.toMap(CustomerProfile::getCustomerId, Function.identity()));
    }

    /** Couple member seen by the shop (name, code, phone). */
    public static AdminCoupleMemberResponse adminMember(Integer customerId, Map<Long, CustomerProfile> profiles) {
        if (customerId == null) {
            return null;
        }
        CustomerProfile profile = profiles.get(customerId.longValue());
        return profile == null ? new AdminCoupleMemberResponse(customerId, null, null, null)
                : new AdminCoupleMemberResponse(customerId, profile.getCustomerCode(), profile.getFullName(), profile.getPhone());
    }

    private static CoupleMemberResponse member(Integer customerId, Map<Long, CustomerProfile> profiles) {
        if (customerId == null) {
            return null;
        }
        CustomerProfile profile = profiles.get(customerId.longValue());
        return new CoupleMemberResponse(customerId, profile == null ? null : profile.getFullName());
    }
}
