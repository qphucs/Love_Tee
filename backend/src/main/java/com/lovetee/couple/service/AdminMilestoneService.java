package com.lovetee.couple.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.FieldErrorResponse;
import com.lovetee.couple.dto.request.MilestoneUpsertRequest;
import com.lovetee.couple.dto.response.AdminMilestoneResponse;
import com.lovetee.couple.dto.response.AdminMilestoneVoucherResponse;
import com.lovetee.couple.entity.Milestone;
import com.lovetee.couple.entity.MilestoneRewardType;
import com.lovetee.couple.repository.CoupleMilestoneRewardRepository;
import com.lovetee.couple.repository.MilestoneRepository;
import com.lovetee.voucher.entity.Voucher;
import com.lovetee.voucher.repository.VoucherRepository;
import com.lovetee.voucher.service.VoucherService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.*;

/**
 * Milestone administration (manager / admin write, POS staff read). One active milestone per number of days.
 * Once a couple reached a milestone its number of days and reward type are locked; name, description, reward
 * settings (for later claims) and on/off may still change. Rewards already reached stay claimable when it is off.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class AdminMilestoneService {

    private final MilestoneRepository milestoneRepository;
    private final CoupleMilestoneRewardRepository rewardRepository;
    private final VoucherRepository voucherRepository;
    private final CoupleViewAssembler assembler;
    private final Clock clock;

    /** [achieved, claimed] of a milestone. */
    private record Counts(long achieved, long claimed) {
        static final Counts NONE = new Counts(0, 0);
    }

    @Transactional(readOnly = true)
    public List<AdminMilestoneResponse> list() {
        List<Milestone> milestones = milestoneRepository.findAllByOrderByRequiredDaysAscMilestoneIdAsc();
        return toResponses(milestones);
    }

    public AdminMilestoneResponse create(MilestoneUpsertRequest request) {
        Milestone milestone = new Milestone();
        milestone.setRequiredDays(request.getRequiredDays());
        milestone.setRewardType(request.getRewardType());
        apply(milestone, request);
        milestone.setIsActive(request.getIsActive() == null || request.getIsActive());
        ensureUniqueDays(milestone);
        milestone.setUpdatedAt(LocalDateTime.now(clock));
        return toResponses(List.of(milestoneRepository.save(milestone))).get(0);
    }

    public AdminMilestoneResponse update(Integer milestoneId, MilestoneUpsertRequest request) {
        Milestone milestone = find(milestoneId);
        boolean reached = rewardRepository.existsByMilestoneMilestoneId(milestoneId);
        if (reached && (!Objects.equals(request.getRequiredDays(), milestone.getRequiredDays())
                || !Objects.equals(request.getRewardType(), milestone.getRewardType()))) {
            throw new ConflictException("Cột mốc đã có cặp đôi đạt nên không thể đổi số ngày hoặc loại phần thưởng");
        }
        milestone.setRequiredDays(request.getRequiredDays());
        milestone.setRewardType(request.getRewardType());
        apply(milestone, request);
        if (request.getIsActive() != null) {
            milestone.setIsActive(request.getIsActive());
        }
        ensureUniqueDays(milestone);
        milestone.setUpdatedAt(LocalDateTime.now(clock));
        return toResponses(List.of(milestone)).get(0);
    }

    public AdminMilestoneResponse setStatus(Integer milestoneId, boolean active) {
        Milestone milestone = find(milestoneId);
        if (active && !Boolean.TRUE.equals(milestone.getIsActive())) {
            milestone.setIsActive(true);
            ensureUniqueDays(milestone);
            if (MilestoneRewardType.VOUCHER.getCode().equals(milestone.getRewardType())) {
                Voucher voucher = milestone.getVoucherId() == null ? null
                        : voucherRepository.findById(milestone.getVoucherId()).orElse(null);
                if (voucher == null || !Boolean.TRUE.equals(voucher.getIsActive())
                        || !voucher.getEndDate().isAfter(LocalDateTime.now(clock))) {
                    throw new ConflictException("Voucher phần thưởng đang tắt hoặc đã hết hạn. Hãy bật hoặc gia hạn voucher trước.");
                }
            }
        } else {
            milestone.setIsActive(active);
        }
        milestone.setUpdatedAt(LocalDateTime.now(clock));
        return toResponses(List.of(milestone)).get(0);
    }

    /** Reward fields by type; irrelevant fields are cleared. All field problems are returned together (400). */
    private void apply(Milestone milestone, MilestoneUpsertRequest request) {
        List<FieldErrorResponse> errors = new ArrayList<>();
        milestone.setMilestoneName(request.getMilestoneName().trim());
        milestone.setDescription(request.getDescription() == null || request.getDescription().isBlank()
                ? null : request.getDescription().trim());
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
                    } else if (!voucher.getEndDate().isAfter(LocalDateTime.now(clock))) {
                        errors.add(new FieldErrorResponse("voucherId", "Voucher " + voucher.getCode() + " đã hết hạn"));
                    }
                    milestone.setVoucherId(request.getVoucherId());
                    milestone.setVoucherValidDays(request.getVoucherValidDays() == null
                            ? VoucherService.DEFAULT_MILESTONE_VALID_DAYS : request.getVoucherValidDays());
                    milestone.setRewardPoints(null);
                }
                case POINTS -> {
                    if (request.getRewardPoints() == null) {
                        errors.add(new FieldErrorResponse("rewardPoints", "Vui lòng nhập số điểm thưởng"));
                    }
                    milestone.setRewardPoints(request.getRewardPoints());
                    milestone.setVoucherId(null);
                    milestone.setVoucherValidDays(null);
                }
                case GIFT -> {
                    milestone.setVoucherId(null);
                    milestone.setVoucherValidDays(null);
                    milestone.setRewardPoints(null);
                }
            }
        }
        if (!errors.isEmpty()) {
            throw new BadRequestException(errors.get(0).message(), errors);
        }
    }

    private void ensureUniqueDays(Milestone milestone) {
        if (Boolean.TRUE.equals(milestone.getIsActive())
                && milestoneRepository.existsActiveWithDays(milestone.getRequiredDays(), milestone.getMilestoneId())) {
            throw new ConflictException("Đã có cột mốc đang bật cho " + milestone.getRequiredDays()
                    + " ngày. Hãy tắt cột mốc đó hoặc chọn số ngày khác.");
        }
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
            return new AdminMilestoneResponse(milestone.getMilestoneId(), milestone.getMilestoneName(),
                    milestone.getRequiredDays(), milestone.getRewardType(),
                    MilestoneRewardType.isValid(milestone.getRewardType())
                            ? milestone.rewardTypeEnum().getLabel() : milestone.getRewardType(),
                    voucher == null ? null : new AdminMilestoneVoucherResponse(voucher.getVoucherId(), voucher.getCode(),
                            voucher.getTitle(), voucher.getIsActive(), voucher.getIsPublic()),
                    milestone.getVoucherValidDays(), milestone.getRewardPoints(), milestone.getDescription(),
                    milestone.getIsActive(), RewardSummaries.of(milestone, voucher), count.achieved(), count.claimed(),
                    count.achieved() > 0, milestone.getUpdatedAt());
        }).toList();
    }

    private Milestone find(Integer milestoneId) {
        return milestoneRepository.findById(milestoneId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy cột mốc #" + milestoneId));
    }
}
