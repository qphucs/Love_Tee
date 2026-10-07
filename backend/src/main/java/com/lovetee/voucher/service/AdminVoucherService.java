package com.lovetee.voucher.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.FieldErrorResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.couple.entity.Milestone;
import com.lovetee.couple.repository.MilestoneRepository;
import com.lovetee.voucher.dto.request.VoucherUpsertRequest;
import com.lovetee.voucher.dto.response.AdminVoucherResponse;
import com.lovetee.voucher.dto.response.AdminVoucherStatsResponse;
import com.lovetee.voucher.dto.response.VoucherLinkedMilestoneResponse;
import com.lovetee.voucher.entity.Voucher;
import com.lovetee.voucher.entity.VoucherDiscountType;
import com.lovetee.voucher.repository.CustomerVoucherRepository;
import com.lovetee.voucher.repository.VoucherRepository;
import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Voucher administration (manager / admin write, POS staff read). No hard delete: switch a voucher off instead.
 * Once a voucher has been used or issued to a customer its code, type, value, couple-only flag and start date are
 * locked; only the title, end date, limits, public flag and on/off may change.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class AdminVoucherService {

    private static final Pattern CODE_PATTERN = Pattern.compile("^[A-Z0-9_-]{3,30}$");
    private static final int MAX_PAGE_SIZE = 100;
    private static final int EXPIRING_SOON_DAYS = 7;
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);
    static final String LOCKED_REASON = "Voucher đã được dùng hoặc đã cấp cho khách: không thể đổi mã, loại giảm, "
            + "giá trị giảm, chỉ cặp đôi và ngày bắt đầu.";

    private final VoucherRepository voucherRepository;
    private final CustomerVoucherRepository customerVoucherRepository;
    private final MilestoneRepository milestoneRepository;
    private final Clock clock;

    /** Per-voucher numbers shown in the admin table. */
    private record Usage(long records, long issued, long active) {
        static final Usage NONE = new Usage(0, 0, 0);
    }

    @Transactional(readOnly = true)
    public PageResponse<AdminVoucherResponse> search(String keyword, Boolean isActive, String discountType,
                                                     Boolean isPublic, int page, int size) {
        Specification<Voucher> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (keyword != null && !keyword.isBlank()) {
                String like = "%" + keyword.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(cb.like(cb.lower(root.get("code")), like), cb.like(cb.lower(root.get("title")), like)));
            }
            if (isActive != null) {
                predicates.add(cb.equal(root.get("isActive"), isActive));
            }
            if (discountType != null && !discountType.isBlank()) {
                predicates.add(cb.equal(root.get("discountType"), discountType.trim()));
            }
            if (isPublic != null) {
                predicates.add(cb.equal(root.get("isPublic"), isPublic));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
        PageRequest pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE),
                Sort.by(Sort.Direction.DESC, "voucherId"));
        Page<Voucher> result = voucherRepository.findAll(spec, pageable);
        Map<Integer, Usage> usage = usageOf(result.getContent());
        Map<Integer, List<VoucherLinkedMilestoneResponse>> milestones = milestonesOf(result.getContent());
        return PageResponse.from(result, voucher -> toResponse(voucher,
                usage.getOrDefault(voucher.getVoucherId(), Usage.NONE),
                milestones.getOrDefault(voucher.getVoucherId(), List.of())));
    }

    @Transactional(readOnly = true)
    public AdminVoucherStatsResponse stats() {
        LocalDateTime now = now();
        return new AdminVoucherStatsResponse(voucherRepository.count(),
                voucherRepository.countByIsActiveTrueAndStartDateLessThanEqualAndEndDateGreaterThanEqual(now, now),
                voucherRepository.countByIsActiveTrueAndEndDateBetween(now, now.plusDays(EXPIRING_SOON_DAYS)),
                voucherRepository.sumUsedCount());
    }

    @Transactional(readOnly = true)
    public AdminVoucherResponse get(Integer voucherId) {
        return toResponse(find(voucherId));
    }

    public AdminVoucherResponse create(VoucherUpsertRequest request) {
        String code = VoucherService.normalize(request.getCode());
        validate(request, code, null);
        if (voucherRepository.existsByCode(code)) {
            throw new ConflictException("Mã voucher " + code + " đã tồn tại");
        }
        Voucher voucher = new Voucher();
        voucher.setCode(code);
        voucher.setDiscountType(request.getDiscountType());
        voucher.setDiscountValue(request.getDiscountValue());
        voucher.setIsCoupleOnly(Boolean.TRUE.equals(request.getIsCoupleOnly()));
        voucher.setStartDate(request.getStartDate());
        voucher.setUsedCount(0);
        applyEditable(voucher, request);
        voucher.setIsActive(request.getIsActive() == null || request.getIsActive());
        return toResponse(voucherRepository.save(voucher));
    }

    public AdminVoucherResponse update(Integer voucherId, VoucherUpsertRequest request) {
        Voucher voucher = find(voucherId);
        String code = VoucherService.normalize(request.getCode());
        validate(request, code, voucher);

        if (isLocked(voucher)) {
            boolean changed = !code.equals(voucher.getCode())
                    || !Objects.equals(request.getDiscountType(), voucher.getDiscountType())
                    || request.getDiscountValue().compareTo(voucher.getDiscountValue()) != 0
                    || Boolean.TRUE.equals(request.getIsCoupleOnly()) != Boolean.TRUE.equals(voucher.getIsCoupleOnly())
                    || !sameMinute(request.getStartDate(), voucher.getStartDate());
            if (changed) {
                throw new ConflictException(LOCKED_REASON);
            }
        } else {
            if (!code.equals(voucher.getCode()) && voucherRepository.existsByCode(code)) {
                throw new ConflictException("Mã voucher " + code + " đã tồn tại");
            }
            voucher.setCode(code);
            voucher.setDiscountType(request.getDiscountType());
            voucher.setDiscountValue(request.getDiscountValue());
            voucher.setIsCoupleOnly(Boolean.TRUE.equals(request.getIsCoupleOnly()));
            voucher.setStartDate(request.getStartDate());
        }
        applyEditable(voucher, request);
        if (request.getIsActive() != null) {
            changeActive(voucher, request.getIsActive());
        }
        return toResponse(voucher);
    }

    public AdminVoucherResponse setStatus(Integer voucherId, boolean active) {
        Voucher voucher = find(voucherId);
        changeActive(voucher, active);
        return toResponse(voucher);
    }

    // ------------------------------------------------------------------ rules

    private void changeActive(Voucher voucher, boolean active) {
        if (!active && Boolean.TRUE.equals(voucher.getIsActive())) {
            List<Milestone> linked = milestoneRepository.findByVoucherIdAndIsActiveTrue(voucher.getVoucherId());
            if (!linked.isEmpty()) {
                String names = linked.stream().map(Milestone::getMilestoneName).collect(Collectors.joining(", "));
                throw new ConflictException("Voucher đang là phần thưởng của cột mốc đang bật: " + names
                        + ". Hãy đổi voucher của cột mốc hoặc tắt cột mốc trước.");
            }
        }
        voucher.setIsActive(active);
    }

    /** Fields that may always change (also on a locked voucher). */
    private static void applyEditable(Voucher voucher, VoucherUpsertRequest request) {
        voucher.setTitle(request.getTitle().trim());
        voucher.setMinInvoiceValue(request.getMinInvoiceValue() == null ? BigDecimal.ZERO : request.getMinInvoiceValue());
        voucher.setMaxDiscountAmount(request.getMaxDiscountAmount());
        voucher.setUsageLimit(request.getUsageLimit() == null ? 0 : request.getUsageLimit());
        voucher.setIsPublic(Boolean.TRUE.equals(request.getIsPublic()));
        voucher.setEndDate(request.getEndDate());
    }

    /** Field-level rules on top of Bean Validation; all problems are returned together (400). */
    private static void validate(VoucherUpsertRequest request, String code, Voucher existing) {
        List<FieldErrorResponse> errors = new ArrayList<>();
        if (!CODE_PATTERN.matcher(code).matches()) {
            errors.add(new FieldErrorResponse("code", "Mã gồm 3 - 30 ký tự chữ in hoa, số, dấu - hoặc _"));
        }
        if (!VoucherDiscountType.isValid(request.getDiscountType())) {
            errors.add(new FieldErrorResponse("discountType", "Loại giảm giá không hợp lệ"));
        } else {
            BigDecimal value = request.getDiscountValue();
            switch (VoucherDiscountType.fromCode(request.getDiscountType())) {
                case PERCENT -> {
                    if (value.compareTo(BigDecimal.ONE) < 0 || value.compareTo(HUNDRED) > 0) {
                        errors.add(new FieldErrorResponse("discountValue", "Phần trăm giảm phải từ 1 đến 100"));
                    }
                }
                case FIXED, FREE_SHIPPING -> {
                    if (value.signum() <= 0) {
                        errors.add(new FieldErrorResponse("discountValue", "Giá trị giảm phải lớn hơn 0"));
                    }
                }
                case GIFT -> {
                    // value is not used for gifts
                }
            }
        }
        if (request.getStartDate() != null && request.getEndDate() != null
                && !request.getEndDate().isAfter(request.getStartDate())) {
            errors.add(new FieldErrorResponse("endDate", "Ngày kết thúc phải sau ngày bắt đầu"));
        }
        if (existing != null && request.getUsageLimit() != null && request.getUsageLimit() > 0
                && request.getUsageLimit() < existing.getUsedCount()) {
            errors.add(new FieldErrorResponse("usageLimit",
                    "Giới hạn lượt dùng phải từ " + existing.getUsedCount() + " (số lượt đã dùng) trở lên, hoặc 0 = không giới hạn"));
        }
        if (!errors.isEmpty()) {
            throw new BadRequestException(errors.get(0).message(), errors);
        }
    }

    private boolean isLocked(Voucher voucher) {
        return (voucher.getUsedCount() != null && voucher.getUsedCount() > 0)
                || customerVoucherRepository.existsByVoucherVoucherId(voucher.getVoucherId());
    }

    // ------------------------------------------------------------------ mapping

    private AdminVoucherResponse toResponse(Voucher voucher) {
        return toResponse(voucher, usageOf(List.of(voucher)).getOrDefault(voucher.getVoucherId(), Usage.NONE),
                milestonesOf(List.of(voucher)).getOrDefault(voucher.getVoucherId(), List.of()));
    }

    private static AdminVoucherResponse toResponse(Voucher voucher, Usage usage,
                                                   List<VoucherLinkedMilestoneResponse> milestones) {
        boolean locked = (voucher.getUsedCount() != null && voucher.getUsedCount() > 0) || usage.records() > 0;
        return new AdminVoucherResponse(voucher.getVoucherId(), voucher.getCode(), voucher.getTitle(),
                voucher.getDiscountType(), VoucherDiscountType.isValid(voucher.getDiscountType())
                        ? voucher.discountTypeEnum().getLabel() : voucher.getDiscountType(),
                voucher.getDiscountValue(), voucher.getMinInvoiceValue(), voucher.getMaxDiscountAmount(),
                voucher.getUsageLimit(), voucher.getUsedCount(), voucher.getIsCoupleOnly(), voucher.getIsPublic(),
                voucher.getStartDate(), voucher.getEndDate(), voucher.getIsActive(),
                VoucherDiscountCalculator.customerText(voucher), usage.issued(), usage.active(), milestones, locked,
                locked ? LOCKED_REASON : null);
    }

    private Map<Integer, Usage> usageOf(List<Voucher> vouchers) {
        if (vouchers.isEmpty()) {
            return Map.of();
        }
        List<Integer> ids = vouchers.stream().map(Voucher::getVoucherId).toList();
        Map<Integer, Usage> usage = new HashMap<>();
        for (Object[] row : customerVoucherRepository.countByVoucher(ids, now())) {
            usage.put((Integer) row[0], new Usage(toLong(row[1]), toLong(row[2]), toLong(row[3])));
        }
        return usage;
    }

    private Map<Integer, List<VoucherLinkedMilestoneResponse>> milestonesOf(List<Voucher> vouchers) {
        if (vouchers.isEmpty()) {
            return Map.of();
        }
        return milestoneRepository.findByVoucherIdIn(vouchers.stream().map(Voucher::getVoucherId).toList()).stream()
                .sorted(Comparator.comparing(Milestone::getRequiredDays))
                .collect(Collectors.groupingBy(Milestone::getVoucherId, Collectors.mapping(milestone ->
                        new VoucherLinkedMilestoneResponse(milestone.getMilestoneId(), milestone.getMilestoneName(),
                                milestone.getRequiredDays(), milestone.getIsActive()), Collectors.toList())));
    }

    private Voucher find(Integer voucherId) {
        return voucherRepository.findById(voucherId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy voucher #" + voucherId));
    }

    /** Date pickers send minutes only; stored dates may carry seconds. */
    private static boolean sameMinute(LocalDateTime first, LocalDateTime second) {
        return first != null && second != null
                && first.truncatedTo(ChronoUnit.MINUTES).equals(second.truncatedTo(ChronoUnit.MINUTES));
    }

    private static long toLong(Object value) {
        return value == null ? 0 : ((Number) value).longValue();
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock);
    }
}
