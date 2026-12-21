package com.lovetee.couple.service;

import com.lovetee.common.search.DateRanges;
import com.lovetee.common.search.KeywordSearch;
import java.time.LocalDate;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.PageResponse;
import com.lovetee.couple.dto.response.*;
import com.lovetee.couple.entity.Couple;
import com.lovetee.couple.entity.CoupleMilestoneReward;
import com.lovetee.couple.entity.CoupleStatus;
import com.lovetee.couple.repository.CoupleMilestoneRewardRepository;
import com.lovetee.couple.repository.CouplePointLogRepository;
import com.lovetee.couple.repository.CoupleRepository;
import com.lovetee.couple.repository.CoupleInsightQuery;
import com.lovetee.couple.repository.MilestoneRepository;
import com.lovetee.customer.repository.CustomerQuery;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.voucher.repository.CustomerVoucherRepository;
import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Couples seen by the shop. The admin may move the start of an active couple's love-day counter (paired_at), also
 * more than a year back; everything else is read only. Times come with serverNow.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AdminCoupleService {

    private static final int MAX_PAGE_SIZE = 100;
    private static final Set<String> STATUSES = Arrays.stream(CoupleStatus.values()).map(CoupleStatus::getCode)
            .collect(Collectors.toUnmodifiableSet());

    private final CoupleRepository coupleRepository;
    private final CoupleMilestoneRewardRepository rewardRepository;
    private final CouplePointLogRepository pointLogRepository;
    private final CustomerVoucherRepository customerVoucherRepository;
    private final CustomerProfileRepository customerProfileRepository;
    private final CoupleViewAssembler assembler;
    private final LoveDayCalculator loveDayCalculator;
    private final CoupleInsightQuery insightQuery;
    private final MilestoneRepository milestoneRepository;
    private final CustomerQuery customerQuery;
    private final MilestoneService milestoneService;

    private static final LocalDate EARLIEST_LOVE_START = LocalDate.of(1950, 1, 1);

    /** keyword: couple name, member name, phone or customer code; fromDate / toDate: created in that date range. */
    public PageResponse<AdminCoupleSummaryResponse> search(String keyword, String status, LocalDate fromDate,
                                                           LocalDate toDate, int page, int size) {
        if (status != null && !status.isBlank() && !STATUSES.contains(status)) {
            throw new BadRequestException("Trạng thái cặp đôi không hợp lệ: " + status);
        }
        DateRanges.requireOrdered(fromDate, toDate);
        List<Integer> memberIds = keyword == null || keyword.isBlank() ? null
                : customerProfileRepository.findIdsMatching(KeywordSearch.pattern(keyword)).stream()
                .map(Long::intValue).toList();
        Specification<Couple> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (status != null && !status.isBlank()) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            Predicate created = DateRanges.within(cb, root.<LocalDateTime>get("createdAt"), fromDate, toDate);
            if (created != null) {
                predicates.add(created);
            }
            if (memberIds != null) {
                List<Predicate> matches = new ArrayList<>();
                matches.add(KeywordSearch.anyContains(cb, keyword, root.get("coupleName")));
                if (!memberIds.isEmpty()) {
                    matches.add(root.get("ownerCustomerId").in(memberIds));
                    matches.add(root.get("partnerCustomerId").in(memberIds));
                }
                predicates.add(cb.or(matches.toArray(new Predicate[0])));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
        PageRequest pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE),
                Sort.by(Sort.Direction.DESC, "coupleId"));
        Page<Couple> result = coupleRepository.findAll(spec, pageable);

        List<Couple> couples = result.getContent();
        Set<Integer> customerIds = new HashSet<>();
        couples.forEach(couple -> {
            customerIds.add(couple.getOwnerCustomerId());
            if (couple.getPartnerCustomerId() != null) {
                customerIds.add(couple.getPartnerCustomerId());
            }
        });
        Map<Long, CustomerProfile> profiles = assembler.profilesOf(customerIds);
        Map<Integer, long[]> counts = new HashMap<>();
        if (!couples.isEmpty()) {
            for (Object[] row : rewardRepository.countByCouple(couples.stream().map(Couple::getCoupleId).toList())) {
                counts.put((Integer) row[0], new long[]{((Number) row[1]).longValue(),
                        row[2] == null ? 0 : ((Number) row[2]).longValue()});
            }
        }
        LocalDateTime now = loveDayCalculator.now();
        return PageResponse.from(result, couple -> summary(couple, profiles, counts.get(couple.getCoupleId()), now));
    }

    public AdminCoupleDetailResponse detail(Integer coupleId) {
        Couple couple = coupleRepository.findById(coupleId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy cặp đôi #" + coupleId));
        List<CoupleRewardResponse> rewards = assembler.rewardResponses(rewardRepository.findByCoupleIdWithMilestone(coupleId));
        long claimed = rewards.stream().filter(reward -> "claimed".equals(reward.status())).count();
        Map<Long, CustomerProfile> profiles = assembler.profilesOf(
                Arrays.asList(couple.getOwnerCustomerId(), couple.getPartnerCustomerId()));
        List<AdminCoupleVoucherResponse> vouchers = customerVoucherRepository.findByCoupleIdWithVoucher(coupleId).stream()
                .map(record -> new AdminCoupleVoucherResponse(record.getCustomerVoucherId(), record.getVoucher().getCode(),
                        record.getVoucher().getTitle(), record.getStatus(), record.source(), record.getMilestoneId(),
                        record.getAssignedAt(), record.getExpiresAt(), record.getUsedAt()))
                .toList();
        List<CouplePointLogResponse> logs = pointLogRepository.findByCoupleIdOrderByCreatedAtDescLogIdDesc(coupleId).stream()
                .map(log -> new CouplePointLogResponse(log.getLogId(), log.getPointsChange(), log.getReason(),
                        log.getInvoiceId(), log.getCreatedAt()))
                .toList();
        LocalDateTime now = loveDayCalculator.now();
        return new AdminCoupleDetailResponse(summary(couple, profiles, new long[]{rewards.size(), claimed}, now),
                rewards, vouchers, logs, now, insight(couple, now));
    }

    /**
     * Moves the love-day counter of an active couple to start at loveStartDate 00:00 (today: not after now) and the
     * shown "ngày bắt đầu yêu" with it. Milestones already received get achieved_at = new start + required days, so
     * the timeline stays in order; milestones the new love days reach are granted at once (both members are told).
     * A date that would bring the counter below a milestone already received is refused.
     */
    @Transactional
    public AdminCoupleDetailResponse changeLoveStart(Integer coupleId, LocalDate loveStartDate) {
        Couple couple = coupleRepository.findForUpdate(coupleId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy cặp đôi #" + coupleId));
        if (!CoupleStatus.ACTIVE.is(couple.getStatus()) || couple.getPairedAt() == null) {
            throw new ConflictException("Chỉ sửa được ngày bắt đầu yêu của cặp đôi đang yêu");
        }
        LocalDateTime now = loveDayCalculator.now();
        if (loveStartDate.isBefore(EARLIEST_LOVE_START) || loveStartDate.isAfter(now.toLocalDate())) {
            throw new BadRequestException("Ngày bắt đầu yêu không hợp lệ");
        }
        LocalDateTime pairedAt = loveStartDate.atStartOfDay();
        long loveDays = LoveDayCalculator.loveDays(pairedAt, now);
        List<CoupleMilestoneReward> received = rewardRepository.findByCoupleIdWithMilestone(coupleId);
        int reached = received.stream()
                .mapToInt(reward -> reward.getMilestone().getRequiredDays()).max().orElse(0);
        if (loveDays < reached) {
            throw new BadRequestException("Cặp đôi đã đạt mốc " + reached + " ngày, ngày bắt đầu yêu phải từ "
                    + DateTimeFormatter.ofPattern("dd/MM/yyyy").format(now.toLocalDate().minusDays(reached))
                    + " trở về trước");
        }
        couple.setPairedAt(pairedAt);
        couple.setAnniversaryDate(loveStartDate);
        received.forEach(reward -> reward.setAchievedAt(
                LoveDayCalculator.reachedAt(pairedAt, reward.getMilestone().getRequiredDays())));
        coupleRepository.saveAndFlush(couple);
        milestoneService.checkAndGrant(couple);
        return detail(coupleId);
    }

    /** Orders of both since pairing, sizes of each, next moment (active couples only). */
    private CoupleInsightResponse insight(Couple couple, LocalDateTime now) {
        if (!CoupleStatus.ACTIVE.is(couple.getStatus()) || couple.getPairedAt() == null || couple.getPartnerCustomerId() == null) {
            return null;
        }
        List<Integer> members = List.of(couple.getOwnerCustomerId(), couple.getPartnerCustomerId());
        Object[] totals = insightQuery.totals(members, couple.getPairedAt());
        long loveDays = LoveDayCalculator.loveDays(couple.getPairedAt(), now);
        NextLoveMoment next = NextLoveMoment.of(couple.getPairedAt(), loveDays, now.toLocalDate(),
                milestoneRepository.findByIsActiveTrueOrderByRequiredDaysAsc());
        return new CoupleInsightResponse((BigDecimal) totals[1], (Long) totals[0],
                insightQuery.latest(members, couple.getPairedAt(), 10),
                customerQuery.usualSizes(couple.getOwnerCustomerId()), customerQuery.usualSizes(couple.getPartnerCustomerId()),
                next.name(), next.days(), next.daysLeft());
    }

    /** loveDays: counting for an active couple, frozen at ended_at for an archived one, null before pairing. */
    private static AdminCoupleSummaryResponse summary(Couple couple, Map<Long, CustomerProfile> profiles, long[] counts,
                                                      LocalDateTime now) {
        Long loveDays = couple.getPairedAt() == null ? null
                : LoveDayCalculator.loveDays(couple.getPairedAt(), couple.getEndedAt() != null ? couple.getEndedAt() : now);
        return new AdminCoupleSummaryResponse(couple.getCoupleId(), couple.getCoupleName(), couple.getStatus(),
                CoupleViewAssembler.adminMember(couple.getOwnerCustomerId(), profiles),
                CoupleViewAssembler.adminMember(couple.getPartnerCustomerId(), profiles),
                couple.getCreatedAt(), couple.getPairedAt(), couple.getAnniversaryDate(), couple.getCouplePhotoUrl(),
                couple.getEndedAt(), loveDays, couple.getSharedPoints(),
                counts == null ? 0 : counts[0], counts == null ? 0 : counts[1],
                CoupleStatus.PENDING.is(couple.getStatus()) ? couple.getInviteExpiresAt() : null, now);
    }
}
