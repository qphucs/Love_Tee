package com.lovetee.couple.service;

import com.lovetee.common.search.DateRanges;
import com.lovetee.couple.dto.response.AdminCoupleMemberResponse;
import com.lovetee.common.search.KeywordSearch;
import com.lovetee.common.search.TextFold;
import java.time.LocalDate;
import java.time.LocalDateTime;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.FieldErrorResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.Paging;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import com.lovetee.couple.dto.request.MilestoneUpsertRequest;
import com.lovetee.couple.dto.response.*;
import com.lovetee.couple.entity.*;
import com.lovetee.couple.repository.CoupleMilestoneRewardRepository;
import com.lovetee.couple.repository.CoupleRepository;
import com.lovetee.couple.repository.MilestoneRepository;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.notification.entity.NotificationType;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.voucher.entity.Voucher;
import com.lovetee.voucher.repository.VoucherRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Milestone administration (admin only), rule B8. One active milestone per number of
 * days. Once a couple reached a milestone its number of days and its reward (type, voucher, points) are locked:
 * only the name, the description and on/off may change, a different reward needs a new milestone.
 * Rewards already reached stay claimable when the milestone is switched off.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class AdminMilestoneService {

    private final MilestoneRepository milestoneRepository;
    private final CoupleMilestoneRewardRepository rewardRepository;
    private final CoupleRepository coupleRepository;
    private final VoucherRepository voucherRepository;
    private final CoupleViewAssembler assembler;
    private final NotificationService notificationService;
    private final LoveDayCalculator loveDayCalculator;

    /** [achieved, claimed] of a milestone. */
    private record Counts(long achieved, long claimed) {
        static final Counts NONE = new Counts(0, 0);
    }

    /**
     * keyword: code or name; status: active | inactive; rewardType: voucher | points | gift;
     * sort: days | code | name with ,asc / ,desc (default: days ascending); fromDate / toDate: created in that date range.
     */
    @Transactional(readOnly = true)
    public PageResponse<AdminMilestoneResponse> list(String keyword, String status, String rewardType, String sort,
                                                     LocalDate fromDate, LocalDate toDate, int page, int size) {
        Specification<Milestone> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (keyword != null && !keyword.isBlank()) {
                predicates.add(KeywordSearch.anyContains(cb, keyword, root.get("milestoneCode"), root.get("milestoneName")));
            }
            Predicate created = DateRanges.within(cb, root.<LocalDateTime>get("createdAt"), fromDate, toDate);
            if (created != null) {
                predicates.add(created);
            }
            if ("active".equalsIgnoreCase(status)) {
                predicates.add(cb.isTrue(root.get("isActive")));
            } else if ("inactive".equalsIgnoreCase(status)) {
                predicates.add(cb.isFalse(root.get("isActive")));
            }
            if (rewardType != null && !rewardType.isBlank()) {
                predicates.add(cb.equal(root.get("rewardType"), rewardType.trim()));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
        Page<Milestone> result = milestoneRepository.findAll(spec, Paging.of(page, size, sortOf(sort)));
        return PageResponse.of(toResponses(result.getContent()), result.getNumber(), result.getSize(), result.getTotalElements());
    }

    @Transactional(readOnly = true)
    public AdminMilestoneResponse get(Integer milestoneId) {
        return toResponses(List.of(find(milestoneId))).get(0);
    }

    private static Sort sortOf(String sort) {
        Map<String, String> fields = Map.of("days", "requiredDays", "code", "milestoneId", "name", "milestoneName");
        if (sort == null || sort.isBlank()) {
            return Sort.by(Sort.Order.asc("requiredDays"), Sort.Order.asc("milestoneId"));
        }
        String[] parts = sort.trim().toLowerCase(Locale.ROOT).split(",");
        String field = fields.get(parts[0]);
        if (field == null) {
            throw new BadRequestException("Không sắp xếp được theo " + parts[0]);
        }
        Sort.Direction direction = parts.length > 1 && parts[1].equals("desc") ? Sort.Direction.DESC : Sort.Direction.ASC;
        return field.equals("milestoneId") ? Sort.by(direction, field) : Sort.by(direction, field).and(Sort.by("milestoneId"));
    }

    public AdminMilestoneResponse create(MilestoneUpsertRequest request) {
        Milestone milestone = new Milestone();
        milestone.setRequiredDays(request.getRequiredDays());
        milestone.setRewardType(request.getRewardType());
        applyName(milestone, request);
        applyReward(milestone, request);
        milestone.setIsActive(request.getIsActive() == null || request.getIsActive());
        ensureUniqueDays(milestone);
        return toResponses(List.of(milestoneRepository.save(milestone))).get(0);
    }

    public AdminMilestoneResponse update(Integer milestoneId, MilestoneUpsertRequest request) {
        Milestone milestone = find(milestoneId);
        if (rewardRepository.existsByMilestoneMilestoneId(milestoneId)) {
            if (!Objects.equals(request.getRequiredDays(), milestone.getRequiredDays())
                    || !Objects.equals(request.getRewardType(), milestone.getRewardType())
                    || !Objects.equals(rewardVoucherOf(request), milestone.getVoucherId())
                    || !Objects.equals(rewardPointsOf(request), milestone.getRewardPoints())) {
                throw new ConflictException("Cột mốc đã có cặp đôi đạt nên không thể đổi số ngày hoặc phần thưởng. "
                        + "Hãy tắt cột mốc này và tạo cột mốc mới.");
            }
            applyName(milestone, request);
        } else {
            milestone.setRequiredDays(request.getRequiredDays());
            milestone.setRewardType(request.getRewardType());
            applyName(milestone, request);
            applyReward(milestone, request);
        }
        if (request.getIsActive() != null) {
            milestone.setIsActive(request.getIsActive());
        }
        ensureUniqueDays(milestone);
        return toResponses(List.of(milestone)).get(0);
    }

    public AdminMilestoneResponse setStatus(Integer milestoneId, boolean active) {
        Milestone milestone = find(milestoneId);
        if (active && !Boolean.TRUE.equals(milestone.getIsActive())) {
            milestone.setIsActive(true);
            ensureUniqueDays(milestone);
            if (MilestoneRewardType.VOUCHER.is(milestone.getRewardType())) {
                Voucher voucher = milestone.getVoucherId() == null ? null
                        : voucherRepository.findById(milestone.getVoucherId()).orElse(null);
                if (voucher == null || !Boolean.TRUE.equals(voucher.getIsActive())
                        || !voucher.getEndDate().isAfter(loveDayCalculator.now())) {
                    throw new ConflictException("Voucher phần thưởng đang tắt hoặc đã hết hạn. Hãy bật hoặc gia hạn voucher trước.");
                }
            }
        } else {
            milestone.setIsActive(active);
        }
        return toResponses(List.of(milestone)).get(0);
    }

    /**
     * GET /admin/milestones/{id}/couples: couples that reached the milestone and the state of their reward, paged.
     * keyword: couple name, member name, customer code or phone (no case, no marks); fromDate / toDate: the day the
     * milestone was reached (both days included).
     */
    @Transactional(readOnly = true)
    public PageResponse<MilestoneCoupleResponse> couplesOf(Integer milestoneId, String keyword, LocalDate fromDate,
                                                           LocalDate toDate, int page, int size) {
        DateRanges.requireOrdered(fromDate, toDate);
        List<MilestoneCoupleResponse> matched = couplesOf(milestoneId).stream()
                .filter(row -> TextFold.matches(keyword, row.coupleName(), memberText(row.owner()), memberText(row.partner())))
                .filter(row -> reachedOn(row.achievedAt(), fromDate, toDate))
                .toList();
        return PageResponse.slice(matched, page, size);
    }

    /** Customer code, name and phone of a member, as one text for the keyword. */
    private static String memberText(AdminCoupleMemberResponse member) {
        return member == null ? null : String.join(" ", Objects.toString(member.customerCode(), ""),
                Objects.toString(member.fullName(), ""), Objects.toString(member.phone(), ""));
    }

    /** Reached on a day inside the range; without a range every couple passes. */
    private static boolean reachedOn(LocalDateTime achievedAt, LocalDate fromDate, LocalDate toDate) {
        if (fromDate == null && toDate == null) {
            return true;
        }
        if (achievedAt == null) {
            return false;
        }
        LocalDate day = achievedAt.toLocalDate();
        return (fromDate == null || !day.isBefore(fromDate)) && (toDate == null || !day.isAfter(toDate));
    }

    private List<MilestoneCoupleResponse> couplesOf(Integer milestoneId) {
        find(milestoneId);
        List<CoupleMilestoneReward> rewards = rewardRepository.findByMilestoneIdWithMilestone(milestoneId);
        Map<Integer, Couple> couples = couplesById(rewards);
        Map<Long, CustomerProfile> profiles = membersOf(couples.values());
        return rewards.stream().map(reward -> {
            Couple couple = couples.get(reward.getCoupleId());
            return new MilestoneCoupleResponse(reward.getRewardId(), reward.getStatus(), reward.getAchievedAt(),
                    reward.getClaimedAt(), reward.getFulfilledAt(), reward.getCoupleId(),
                    couple == null ? null : couple.getCoupleName(), couple == null ? null : couple.getStatus(),
                    couple == null ? null : CoupleViewAssembler.adminMember(couple.getOwnerCustomerId(), profiles),
                    couple == null ? null : CoupleViewAssembler.adminMember(couple.getPartnerCustomerId(), profiles));
        }).toList();
    }

    /** GET /admin/couple-milestone-rewards/gifts: claimed gifts the shop has not handed over yet ("Quà cần trao"). */
    @Transactional(readOnly = true)
    public List<GiftToFulfilResponse> giftsToFulfil() {
        List<CoupleMilestoneReward> rewards = rewardRepository.findGiftsToFulfil();
        Map<Integer, Couple> couples = couplesById(rewards);
        Map<Long, CustomerProfile> profiles = membersOf(couples.values());
        return rewards.stream().map(reward -> {
            Milestone milestone = reward.getMilestone();
            Couple couple = couples.get(reward.getCoupleId());
            return new GiftToFulfilResponse(reward.getRewardId(), milestone.getMilestoneId(),
                    milestone.getMilestoneName(), milestone.getRequiredDays(), milestone.getDescription(),
                    reward.getClaimedAt(), reward.getCoupleId(), couple == null ? null : couple.getCoupleName(),
                    couple == null ? null : CoupleViewAssembler.adminMember(couple.getOwnerCustomerId(), profiles),
                    couple == null ? null : CoupleViewAssembler.adminMember(couple.getPartnerCustomerId(), profiles));
        }).toList();
    }

    /** PUT /admin/couple-milestone-rewards/{id}/fulfill: the shop handed the gift over (fulfilled_at = now). */
    public CoupleRewardResponse fulfill(Integer rewardId) {
        CoupleMilestoneReward reward = rewardRepository.findForUpdate(rewardId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phần thưởng #" + rewardId));
        if (!MilestoneRewardType.GIFT.is(reward.getMilestone().getRewardType())) {
            throw new ConflictException("Chỉ quà tặng mới cần đánh dấu đã trao");
        }
        if (!MilestoneRewardStatus.CLAIMED.is(reward.getStatus())) {
            throw new ConflictException("Cặp đôi chưa nhận quà này");
        }
        if (reward.getFulfilledAt() != null) {
            throw new ConflictException("Quà này đã được đánh dấu đã trao");
        }
        reward.setFulfilledAt(loveDayCalculator.now());
        coupleRepository.findById(reward.getCoupleId()).ifPresent(couple -> {
            for (CustomerProfile member : membersOf(List.of(couple)).values()) {
                notificationService.notify(member.getAccountId(), NotificationType.MILESTONE_REWARD,
                        "Quà " + reward.getMilestone().getMilestoneName() + " đã được trao",
                        "Shop đã trao quà cột mốc " + reward.getMilestone().getRequiredDays() + " ngày cho hai bạn.",
                        null, null);
            }
        });
        return assembler.rewardResponse(reward);
    }

    private void applyName(Milestone milestone, MilestoneUpsertRequest request) {
        milestone.setMilestoneName(request.getMilestoneName().trim());
        milestone.setDescription(request.getDescription() == null || request.getDescription().isBlank()
                ? null : request.getDescription().trim());
    }

    /** Reward fields by type; irrelevant fields are cleared. All field problems are returned together (400). */
    private void applyReward(Milestone milestone, MilestoneUpsertRequest request) {
        List<FieldErrorResponse> errors = new ArrayList<>();
        if (!MilestoneRewardType.isValid(request.getRewardType())) {
            errors.add(new FieldErrorResponse("rewardType", "Loại phần thưởng không hợp lệ"));
        } else {
            switch (MilestoneRewardType.fromCode(request.getRewardType())) {
                case VOUCHER -> {
                    Voucher voucher = request.getVoucherId() == null ? null
                            : voucherRepository.findById(request.getVoucherId()).orElse(null);
                    if (request.getVoucherId() == null) {
                        errors.add(new FieldErrorResponse("voucherId", "Vui lòng chọn voucher phần thưởng"));
                    } else if (voucher == null) {
                        errors.add(new FieldErrorResponse("voucherId", "Voucher không tồn tại"));
                    } else if (!Boolean.TRUE.equals(voucher.getIsActive())) {
                        errors.add(new FieldErrorResponse("voucherId", "Voucher " + voucher.getCode() + " đang tắt"));
                    } else if (!voucher.getEndDate().isAfter(loveDayCalculator.now())) {
                        errors.add(new FieldErrorResponse("voucherId", "Voucher " + voucher.getCode() + " đã hết hạn"));
                    }
                }
                case POINTS -> {
                    if (request.getRewardPoints() == null) {
                        errors.add(new FieldErrorResponse("rewardPoints", "Vui lòng nhập số điểm thưởng"));
                    }
                }
                case GIFT -> {
                }
            }
        }
        if (!errors.isEmpty()) {
            throw new BadRequestException(errors.get(0).message(), errors);
        }
        milestone.setVoucherId(rewardVoucherOf(request));
        milestone.setRewardPoints(rewardPointsOf(request));
    }

    private static Integer rewardVoucherOf(MilestoneUpsertRequest request) {
        return MilestoneRewardType.VOUCHER.is(request.getRewardType()) ? request.getVoucherId() : null;
    }

    private static Integer rewardPointsOf(MilestoneUpsertRequest request) {
        return MilestoneRewardType.POINTS.is(request.getRewardType()) ? request.getRewardPoints() : null;
    }

    private void ensureUniqueDays(Milestone milestone) {
        if (Boolean.TRUE.equals(milestone.getIsActive())
                && milestoneRepository.existsActiveWithDays(milestone.getRequiredDays(), milestone.getMilestoneId())) {
            throw new ConflictException("Đã có cột mốc đang bật cho " + milestone.getRequiredDays()
                    + " ngày. Hãy tắt cột mốc đó hoặc chọn số ngày khác.");
        }
    }

    private Map<Integer, Couple> couplesById(List<CoupleMilestoneReward> rewards) {
        Set<Integer> ids = rewards.stream().map(CoupleMilestoneReward::getCoupleId).collect(Collectors.toSet());
        return ids.isEmpty() ? Map.of() : coupleRepository.findAllById(ids).stream()
                .collect(Collectors.toMap(Couple::getCoupleId, Function.identity()));
    }

    private Map<Long, CustomerProfile> membersOf(Collection<Couple> couples) {
        List<Integer> ids = new ArrayList<>();
        couples.forEach(couple -> {
            ids.add(couple.getOwnerCustomerId());
            ids.add(couple.getPartnerCustomerId());
        });
        return assembler.profilesOf(ids);
    }

    private List<AdminMilestoneResponse> toResponses(List<Milestone> milestones) {
        if (milestones.isEmpty()) {
            return List.of();
        }
        Map<Integer, Counts> counts = new HashMap<>();
        for (Object[] row : rewardRepository.countByMilestone(milestones.stream().map(Milestone::getMilestoneId).toList())) {
            counts.put((Integer) row[0], new Counts(((Number) row[1]).longValue(),
                    row[2] == null ? 0 : ((Number) row[2]).longValue()));
        }
        Map<Integer, Voucher> vouchers = assembler.templateVouchers(milestones);
        return milestones.stream().map(milestone -> {
            Counts count = counts.getOrDefault(milestone.getMilestoneId(), Counts.NONE);
            Voucher voucher = milestone.getVoucherId() == null ? null : vouchers.get(milestone.getVoucherId());
            return new AdminMilestoneResponse(milestone.getMilestoneId(), milestone.getMilestoneCode(), milestone.getMilestoneName(),
                    milestone.getRequiredDays(), milestone.getRewardType(),
                    MilestoneRewardType.isValid(milestone.getRewardType())
                            ? milestone.rewardTypeEnum().getLabel() : milestone.getRewardType(),
                    voucher == null ? null : new AdminMilestoneVoucherResponse(voucher.getVoucherId(), voucher.getCode(),
                            voucher.getTitle(), voucher.getIsActive(), voucher.getIsPublic()),
                    milestone.getRewardPoints(), milestone.getDescription(), milestone.getIsActive(),
                    RewardSummaries.of(milestone, voucher), count.achieved(), count.claimed(), count.achieved() > 0,
                    milestone.getCreatedAt(), milestone.getUpdatedAt());
        }).toList();
    }

    private Milestone find(Integer milestoneId) {
        return milestoneRepository.findById(milestoneId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy cột mốc #" + milestoneId));
    }
}
