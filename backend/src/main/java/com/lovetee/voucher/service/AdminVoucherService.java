package com.lovetee.voucher.service;

import com.lovetee.common.search.DateRanges;
import com.lovetee.common.search.KeywordSearch;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.FieldErrorResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.Paging;
import com.lovetee.couple.entity.Milestone;
import com.lovetee.couple.repository.MilestoneRepository;
import com.lovetee.voucher.dto.request.VoucherUpsertRequest;
import com.lovetee.voucher.dto.response.AdminVoucherDtos.VoucherDetail;
import com.lovetee.voucher.dto.response.AdminVoucherDtos.VoucherInvoice;
import com.lovetee.voucher.dto.response.AdminVoucherResponse;
import com.lovetee.voucher.dto.response.AdminVoucherStatsResponse;
import com.lovetee.voucher.dto.response.VoucherLinkedMilestoneResponse;
import com.lovetee.voucher.entity.Voucher;
import com.lovetee.voucher.entity.VoucherDiscountType;
import com.lovetee.voucher.repository.CustomerVoucherRepository;
import com.lovetee.voucher.repository.VoucherRepository;
import com.lovetee.voucher.repository.VoucherUsageQuery;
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
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Voucher administration (admin only). No hard delete: switch a voucher off instead.
 * The code is typed by the admin at the creation (customers type it) or generated (VC000001), and never changes.
 * Once a voucher has been used or issued to a customer, only three things may change: a later end date, a higher usage
 * limit, and on/off. A percent voucher is 1–100 % with a maximum discount.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class AdminVoucherService {

    private static final Pattern CODE_PATTERN = Pattern.compile("^[A-Z0-9_-]{3,30}$");
    private static final int MAX_PAGE_SIZE = 100;
    private static final int EXPIRING_SOON_DAYS = 7;
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);
    static final String LOCKED_REASON = "Voucher đã được dùng hoặc đã cấp cho khách: chỉ được gia hạn ngày kết thúc, "
            + "tăng giới hạn lượt dùng hoặc bật/tắt.";

    private final VoucherRepository voucherRepository;
    private final CustomerVoucherRepository customerVoucherRepository;
    private final MilestoneRepository milestoneRepository;
    private final VoucherUsageQuery usageQuery;
    private final Clock clock;

    /** Per-voucher numbers shown in the admin table. */
    private record Usage(long records, long issued, long active) {
        static final Usage NONE = new Usage(0, 0, 0);
    }

    /**
     * state: running (on, started, not ended) | upcoming (not started) | expired (ended); sort: code | startDate |
     * endDate | usedCount | id with ,asc / ,desc.
     */
    @Transactional(readOnly = true)
    public PageResponse<AdminVoucherResponse> search(String keyword, Boolean isActive, String discountType,
                                                     Boolean isPublic, Boolean isCoupleOnly, String state, String sort,
                                                     LocalDate fromDate, LocalDate toDate, int page, int size) {
        DateRanges.requireOrdered(fromDate, toDate);
        LocalDateTime now = now();
        Specification<Voucher> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (keyword != null && !keyword.isBlank()) {
                predicates.add(KeywordSearch.anyContains(cb, keyword, root.get("code"), root.get("title")));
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
            if (isCoupleOnly != null) {
                predicates.add(cb.equal(root.get("isCoupleOnly"), isCoupleOnly));
            }
            // valid at some time inside the range: the voucher period overlaps it
            Predicate valid = DateRanges.overlaps(cb, root.<LocalDateTime>get("startDate"), root.<LocalDateTime>get("endDate"), fromDate, toDate);
            if (valid != null) {
                predicates.add(valid);
            }
            if ("running".equalsIgnoreCase(state)) {
                predicates.add(cb.isTrue(root.get("isActive")));
                predicates.add(cb.lessThanOrEqualTo(root.get("startDate"), now));
                predicates.add(cb.greaterThanOrEqualTo(root.get("endDate"), now));
            } else if ("upcoming".equalsIgnoreCase(state)) {
                predicates.add(cb.greaterThan(root.get("startDate"), now));
            } else if ("expired".equalsIgnoreCase(state)) {
                predicates.add(cb.lessThan(root.get("endDate"), now));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
        PageRequest pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE), sortOf(sort));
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

    /** The voucher with its usage: records issued, invoices in effect and the money they saved. */
    @Transactional(readOnly = true)
    public VoucherDetail get(Integer voucherId) {
        Voucher voucher = find(voucherId);
        return new VoucherDetail(toResponse(voucher), usageQuery.stats(voucherId));
    }

    /** Invoices that used the voucher, newest first (cancelled / refunded ones listed with their status). */
    @Transactional(readOnly = true)
    public PageResponse<VoucherInvoice> invoices(Integer voucherId, int page, int size) {
        find(voucherId);
        int pageSize = Paging.size(size);
        int pageIndex = Paging.page(page);
        return PageResponse.of(usageQuery.invoices(voucherId, pageIndex * pageSize, pageSize), pageIndex, pageSize,
                usageQuery.countInvoices(voucherId));
    }

    public AdminVoucherResponse create(VoucherUpsertRequest request) {
        boolean generated = request.getCode() == null || request.getCode().isBlank();
        String code = generated ? null : VoucherService.normalize(request.getCode());
        validate(request, code, null);
        if (code != null && voucherRepository.existsByCode(code)) {
            throw new ConflictException("Mã voucher " + code + " đã tồn tại");
        }
        Voucher voucher = new Voucher();
        // vouchers.code is NOT NULL UNIQUE: a placeholder until the id is known (generated code VC + id)
        voucher.setCode(generated ? "TMP" + UUID.randomUUID().toString().replace("-", "").substring(0, 20) : code);
        voucher.setDiscountType(request.getDiscountType());
        voucher.setDiscountValue(request.getDiscountValue());
        voucher.setIsCoupleOnly(Boolean.TRUE.equals(request.getIsCoupleOnly()));
        voucher.setStartDate(request.getStartDate());
        voucher.setUsedCount(0);
        voucher.setTitle(request.getTitle().trim());
        voucher.setMinInvoiceValue(request.getMinInvoiceValue() == null ? BigDecimal.ZERO : request.getMinInvoiceValue());
        voucher.setMaxDiscountAmount(maxDiscountOf(request));
        voucher.setIsPublic(Boolean.TRUE.equals(request.getIsPublic()));
        voucher.setUsageLimit(request.getUsageLimit() == null ? 0 : request.getUsageLimit());
        voucher.setEndDate(request.getEndDate());
        voucher.setIsActive(request.getIsActive() == null || request.getIsActive());
        voucher = voucherRepository.saveAndFlush(voucher);
        if (generated) {
            voucher.setCode(nextCode(voucher.getVoucherId()));
            voucher = voucherRepository.saveAndFlush(voucher);
        }
        return toResponse(voucher);
    }

    /**
     * Not used / issued yet: everything but the code. Used or issued: only a later end date, a higher usage limit and
     * on/off; any other change is refused (409) with the list of what changed.
     */
    public AdminVoucherResponse update(Integer voucherId, VoucherUpsertRequest request) {
        Voucher voucher = find(voucherId);
        if (request.getCode() != null && !request.getCode().isBlank()
                && !VoucherService.normalize(request.getCode()).equals(voucher.getCode())) {
            throw new BadRequestException("Không sửa được mã voucher sau khi tạo",
                    List.of(new FieldErrorResponse("code", "Không sửa được mã voucher sau khi tạo")));
        }
        validate(request, null, voucher);

        if (isLocked(voucher)) {
            List<String> changed = lockedChanges(voucher, request);
            if (!changed.isEmpty()) {
                throw new ConflictException(LOCKED_REASON + " Không đổi được: " + String.join(", ", changed) + ".");
            }
            voucher.setEndDate(request.getEndDate());
            voucher.setUsageLimit(request.getUsageLimit() == null ? 0 : request.getUsageLimit());
        } else {
            voucher.setDiscountType(request.getDiscountType());
            voucher.setDiscountValue(request.getDiscountValue());
            voucher.setIsCoupleOnly(Boolean.TRUE.equals(request.getIsCoupleOnly()));
            voucher.setStartDate(request.getStartDate());
            voucher.setTitle(request.getTitle().trim());
            voucher.setMinInvoiceValue(request.getMinInvoiceValue() == null ? BigDecimal.ZERO : request.getMinInvoiceValue());
            voucher.setMaxDiscountAmount(maxDiscountOf(request));
            voucher.setIsPublic(Boolean.TRUE.equals(request.getIsPublic()));
            voucher.setUsageLimit(request.getUsageLimit() == null ? 0 : request.getUsageLimit());
            voucher.setEndDate(request.getEndDate());
        }
        if (request.getIsActive() != null) {
            changeActive(voucher, request.getIsActive());
        }
        return toResponse(voucherRepository.saveAndFlush(voucher));
    }

    /** What a request would change on a used / issued voucher besides the end date (later), the limit (higher) and on/off. */
    private static List<String> lockedChanges(Voucher voucher, VoucherUpsertRequest request) {
        List<String> changed = new ArrayList<>();
        if (!Objects.equals(request.getTitle() == null ? null : request.getTitle().trim(), voucher.getTitle())) {
            changed.add("tên voucher");
        }
        if (!Objects.equals(request.getDiscountType(), voucher.getDiscountType())) {
            changed.add("loại giảm");
        }
        if (!sameAmount(request.getDiscountValue(), voucher.getDiscountValue())) {
            changed.add("giá trị giảm");
        }
        if (!sameAmount(request.getMinInvoiceValue() == null ? BigDecimal.ZERO : request.getMinInvoiceValue(), voucher.getMinInvoiceValue())) {
            changed.add("giá trị đơn tối thiểu");
        }
        if (!sameAmount(maxDiscountOf(request), voucher.getMaxDiscountAmount())) {
            changed.add("mức giảm tối đa");
        }
        if (Boolean.TRUE.equals(request.getIsCoupleOnly()) != Boolean.TRUE.equals(voucher.getIsCoupleOnly())) {
            changed.add("chỉ dành cho cặp đôi");
        }
        if (Boolean.TRUE.equals(request.getIsPublic()) != Boolean.TRUE.equals(voucher.getIsPublic())) {
            changed.add("mã công khai");
        }
        if (!sameMinute(request.getStartDate(), voucher.getStartDate())) {
            changed.add("ngày bắt đầu");
        }
        if (request.getEndDate() != null && voucher.getEndDate() != null
                && request.getEndDate().truncatedTo(ChronoUnit.MINUTES).isBefore(voucher.getEndDate().truncatedTo(ChronoUnit.MINUTES))) {
            changed.add("ngày kết thúc sớm hơn (chỉ được gia hạn)");
        }
        int oldLimit = voucher.getUsageLimit() == null ? 0 : voucher.getUsageLimit();
        int newLimit = request.getUsageLimit() == null ? 0 : request.getUsageLimit();
        boolean limitLowered = oldLimit == 0 ? newLimit != 0 : newLimit != 0 && newLimit < oldLimit;
        if (limitLowered) {
            changed.add("giới hạn lượt dùng thấp hơn (chỉ được tăng)");
        }
        return changed;
    }

    /** The cap of a percent (required) or free-shipping (optional) voucher; fixed and gift vouchers have none. */
    private static BigDecimal maxDiscountOf(VoucherUpsertRequest request) {
        if (!VoucherDiscountType.isValid(request.getDiscountType())) {
            return null;
        }
        VoucherDiscountType type = VoucherDiscountType.fromCode(request.getDiscountType());
        return type == VoucherDiscountType.PERCENT || type == VoucherDiscountType.FREE_SHIPPING
                ? request.getMaxDiscountAmount() : null;
    }

    private static boolean sameAmount(BigDecimal first, BigDecimal second) {
        if (first == null || second == null) {
            return first == null && second == null;
        }
        return first.compareTo(second) == 0;
    }

    private String nextCode(Integer voucherId) {
        String code = String.format("VC%06d", voucherId);
        int suffix = 2;
        while (voucherRepository.existsByCode(code)) {
            code = String.format("VC%06d-%d", voucherId, suffix++);
        }
        return code;
    }

    private static Sort sortOf(String sort) {
        Map<String, String> fields = Map.of("code", "code", "startdate", "startDate", "enddate", "endDate",
                "usedcount", "usedCount", "id", "voucherId");
        if (sort == null || sort.isBlank()) {
            return Sort.by(Sort.Direction.DESC, "voucherId");
        }
        String[] parts = sort.trim().toLowerCase(Locale.ROOT).split(",");
        String field = fields.get(parts[0]);
        if (field == null) {
            throw new BadRequestException("Không sắp xếp được theo " + parts[0]);
        }
        Sort.Direction direction = parts.length > 1 && parts[1].equals("desc") ? Sort.Direction.DESC : Sort.Direction.ASC;
        return field.equals("voucherId") ? Sort.by(direction, field) : Sort.by(direction, field).and(Sort.by(Sort.Direction.DESC, "voucherId"));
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

    /** Field-level rules on top of Bean Validation; all problems are returned together (400). */
    private static void validate(VoucherUpsertRequest request, String code, Voucher existing) {
        List<FieldErrorResponse> errors = new ArrayList<>();
        if (code != null && !CODE_PATTERN.matcher(code).matches()) {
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
                    if (request.getMaxDiscountAmount() == null) {
                        errors.add(new FieldErrorResponse("maxDiscountAmount", "Voucher giảm theo % cần mức giảm tối đa"));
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
