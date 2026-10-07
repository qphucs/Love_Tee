package com.lovetee.couple.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.PageResponse;
import com.lovetee.couple.dto.response.*;
import com.lovetee.couple.entity.Couple;
import com.lovetee.couple.entity.CoupleStatus;
import com.lovetee.couple.repository.CoupleMilestoneRewardRepository;
import com.lovetee.couple.repository.CouplePointLogRepository;
import com.lovetee.couple.repository.CoupleRepository;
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

import java.util.*;

/** Couples seen by the shop (read only: the love date is never edited by staff). */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AdminCoupleService {

    private static final int MAX_PAGE_SIZE = 100;
    private static final Set<String> STATUSES = Set.of("active", "pending", "archived");

    private final CoupleRepository coupleRepository;
    private final CoupleMilestoneRewardRepository rewardRepository;
    private final CouplePointLogRepository pointLogRepository;
    private final CustomerVoucherRepository customerVoucherRepository;
    private final CustomerProfileRepository customerProfileRepository;
    private final CoupleViewAssembler assembler;
    private final LoveDayCalculator loveDayCalculator;

    /** keyword: couple name, member name, phone or customer code. */
    public PageResponse<AdminCoupleSummaryResponse> search(String keyword, String status, int page, int size) {
        if (status != null && !status.isBlank() && !STATUSES.contains(status)) {
            throw new BadRequestException("Trạng thái cặp đôi không hợp lệ: " + status);
        }
        List<Integer> memberIds = keyword == null || keyword.isBlank() ? null
                : customerProfileRepository.findIdsMatching("%" + keyword.trim().toLowerCase(Locale.ROOT) + "%").stream()
                .map(Long::intValue).toList();
        Specification<Couple> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (status != null && !status.isBlank()) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            if (memberIds != null) {
                List<Predicate> matches = new ArrayList<>();
                matches.add(cb.like(cb.lower(root.get("coupleName")), "%" + keyword.trim().toLowerCase(Locale.ROOT) + "%"));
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
        return PageResponse.from(result, couple -> summary(couple, profiles, counts.get(couple.getCoupleId())));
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
        return new AdminCoupleDetailResponse(summary(couple, profiles, new long[]{rewards.size(), claimed}),
                rewards, vouchers, logs);
    }

    private AdminCoupleSummaryResponse summary(Couple couple, Map<Long, CustomerProfile> profiles, long[] counts) {
        boolean active = CoupleStatus.ACTIVE.is(couple.getStatus());
        return new AdminCoupleSummaryResponse(couple.getCoupleId(), couple.getCoupleName(), couple.getStatus(),
                member(couple.getOwnerCustomerId(), profiles), member(couple.getPartnerCustomerId(), profiles),
                active ? couple.getAnniversaryDate() : null,
                active ? loveDayCalculator.loveDays(couple.getAnniversaryDate()) : null,
                couple.getSharedPoints(), counts == null ? 0 : counts[0], counts == null ? 0 : counts[1],
                couple.getInvitedAt(), couple.getCreatedAt());
    }

    private static AdminCoupleMemberResponse member(Integer customerId, Map<Long, CustomerProfile> profiles) {
        if (customerId == null) {
            return null;
        }
        CustomerProfile profile = profiles.get(customerId.longValue());
        return profile == null ? new AdminCoupleMemberResponse(customerId, null, null, null)
                : new AdminCoupleMemberResponse(customerId, profile.getCustomerCode(), profile.getFullName(), profile.getPhone());
    }
}
