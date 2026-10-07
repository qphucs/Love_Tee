package com.lovetee.custom.service;

import com.lovetee.checkout.entity.Invoice;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ForbiddenException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.FieldErrorResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.MoneyFormat;
import com.lovetee.couple.entity.Couple;
import com.lovetee.custom.config.CustomProperties;
import com.lovetee.custom.dto.request.AdminCustomStatusRequest;
import com.lovetee.custom.dto.request.FeeRuleUpdateRequest;
import com.lovetee.custom.dto.response.CustomRequestDetailResponse;
import com.lovetee.custom.dto.response.CustomRequestStatsResponse;
import com.lovetee.custom.dto.response.CustomRequestSummaryResponse;
import com.lovetee.custom.dto.response.FeeRuleResponse;
import com.lovetee.custom.entity.CustomFeeRule;
import com.lovetee.custom.entity.CustomRequest;
import com.lovetee.custom.entity.CustomRequestStatus;
import com.lovetee.custom.mapper.CustomRequestMapper;
import com.lovetee.custom.repository.CustomFeeRuleRepository;
import com.lovetee.custom.repository.CustomRequestRepository;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.product.entity.Product;
import com.lovetee.security.AuthenticatedUser;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

/** Staff side of custom requests: list, statistics, status changes (manager/admin) and the fee table. */
@Service
@RequiredArgsConstructor
@Transactional
public class AdminCustomRequestService {

    private static final int MAX_PAGE_SIZE = 50;
    private static final int MIN_STAFF_NOTE = 5;
    private static final List<String> INVOICE_NOT_IN_EFFECT = List.of("cancelled", "refunded");
    private static final List<String> INVOICE_PRINTABLE = List.of("confirmed", "processing", "shipping", "completed");

    /** Extra list filters matching the "awaiting invoice" and "ready to print" statistic cards. */
    public enum Queue { AWAITING_INVOICE, READY_TO_PRINT }

    public record SearchCriteria(List<String> statuses, String keyword, LocalDate fromDate, LocalDate toDate, Queue queue) {
    }

    private final CustomRequestRepository customRequestRepository;
    private final CustomFeeRuleRepository feeRuleRepository;
    private final CustomRequestWorkflow workflow;
    private final CustomRequestMapper mapper;
    private final CustomProperties properties;

    @Transactional(readOnly = true)
    public PageResponse<CustomRequestSummaryResponse> search(SearchCriteria criteria, int page, int size) {
        PageRequest pageRequest = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE),
                Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by(Sort.Direction.DESC, "customRequestId")));
        Page<CustomRequest> result = customRequestRepository.findAll(matching(criteria), pageRequest);
        return PageResponse.<CustomRequestSummaryResponse>builder()
                .items(mapper.toSummaries(result.getContent(), true))
                .page(result.getNumber()).size(result.getSize())
                .totalItems(result.getTotalElements()).totalPages(result.getTotalPages())
                .build();
    }

    @Transactional(readOnly = true)
    public CustomRequestStatsResponse getStats() {
        Map<String, Long> byStatus = new LinkedHashMap<>();
        Arrays.stream(CustomRequestStatus.values()).forEach(status -> byStatus.put(status.getCode(), 0L));
        long total = 0;
        for (Object[] row : customRequestRepository.countByStatus()) {
            long count = ((Number) row[1]).longValue();
            byStatus.put((String) row[0], count);
            total += count;
        }
        return new CustomRequestStatsResponse(byStatus, customRequestRepository.countApprovedAwaitingInvoice(),
                customRequestRepository.countReadyToPrint(), total);
    }

    /** PUT /admin/custom-requests/{id}/status — manager / admin only. */
    public CustomRequestDetailResponse changeStatus(AuthenticatedUser user, Long customRequestId, AdminCustomStatusRequest body) {
        CustomRequestStatusPolicy.Actor actor = CustomRequestService.actorOf(user);
        if (actor != CustomRequestStatusPolicy.Actor.STAFF) {
            throw new ForbiddenException("Chỉ quản lý hoặc quản trị viên được đổi trạng thái yêu cầu custom");
        }
        CustomRequestStatus target = CustomRequestStatus.fromCode(body.getStatus())
                .orElseThrow(() -> new BadRequestException("Trạng thái không hợp lệ: " + body.getStatus()));

        CustomRequest request = customRequestRepository.findForUpdate(customRequestId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy yêu cầu custom"));
        CustomRequestStatus from = request.getStatus();
        CustomRequestStatusPolicy.Action action = CustomRequestStatusPolicy.staffActionFor(target);
        // Re-checked on the locked row, so two staff members cannot both apply a change.
        CustomRequestStatusPolicy.requireAllowed(workflow.contextOf(request), actor, action);

        String staffNote = body.getStaffNote() == null || body.getStaffNote().isBlank() ? null : body.getStaffNote().trim();
        String historyNote = staffNote;
        switch (action) {
            case START_REVIEW -> request.setHandledByAccountId(user.accountId());
            case APPROVE -> {
                BigDecimal extraFee = body.getExtraFee();
                if (extraFee == null || extraFee.signum() < 0 || extraFee.compareTo(properties.maxApprovedFee()) > 0) {
                    throw new BadRequestException("Phí custom chốt phải từ 0 đến 2.000.000 ₫",
                            List.of(new FieldErrorResponse("extraFee", "Phí custom chốt phải từ 0 đến 2.000.000 ₫")));
                }
                LocalDateTime now = LocalDateTime.now();
                request.setExtraFee(extraFee);
                request.setApprovedAt(now);
                request.setQuoteExpiresAt(now.plusDays(properties.quoteValidDays()));
                request.setHandledByAccountId(user.accountId());
                if (staffNote != null) {
                    request.setStaffNote(staffNote);
                }
                historyNote = "Phí chốt " + MoneyFormat.vnd(extraFee)
                        + (staffNote != null ? ". " + staffNote : "");
            }
            case REQUEST_REVISION, REJECT -> {
                if (staffNote == null || staffNote.length() < MIN_STAFF_NOTE) {
                    throw new BadRequestException("Vui lòng nhập lý do (tối thiểu " + MIN_STAFF_NOTE + " ký tự)",
                            List.of(new FieldErrorResponse("staffNote", "Vui lòng nhập lý do (tối thiểu " + MIN_STAFF_NOTE + " ký tự)")));
                }
                request.setStaffNote(staffNote);
                request.setHandledByAccountId(user.accountId());
            }
            default -> {
                if (request.getHandledByAccountId() == null) {
                    request.setHandledByAccountId(user.accountId());
                }
            }
        }

        workflow.record(request, from, target, user.accountId(), historyNote);
        return mapper.toDetail(request, workflow.contextOf(request), actor);
    }

    // ------------------------------------------------------------------ fee rules

    @Transactional(readOnly = true)
    public List<FeeRuleResponse> getFeeRules() {
        return feeRuleRepository.findAllByOrderByRuleIdAsc().stream().map(AdminCustomRequestService::toFeeRule).toList();
    }

    /** New fees only apply to requests created or resubmitted afterwards; stored item fees are not recomputed. */
    public FeeRuleResponse updateFeeRule(Integer ruleId, FeeRuleUpdateRequest body) {
        CustomFeeRule rule = feeRuleRepository.findById(ruleId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy loại phí"));
        rule.setRuleName(body.getRuleName().trim());
        rule.setFeeAmount(body.getFeeAmount());
        rule.setIsActive(body.getIsActive());
        // Set here as well: @PreUpdate only runs at flush, after the response has been built.
        rule.setUpdatedAt(LocalDateTime.now());
        return toFeeRule(feeRuleRepository.save(rule));
    }

    private static FeeRuleResponse toFeeRule(CustomFeeRule rule) {
        return new FeeRuleResponse(rule.getRuleId(), rule.getRuleKey(), rule.getRuleName(), rule.getFeeAmount(),
                rule.getIsActive(), rule.getUpdatedAt());
    }

    // ------------------------------------------------------------------ search

    private static Specification<CustomRequest> matching(SearchCriteria criteria) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            List<CustomRequestStatus> statuses = CustomRequestService.parseStatuses(criteria.statuses());
            if (!statuses.isEmpty()) {
                predicates.add(root.get("status").in(statuses));
            }
            if (criteria.fromDate() != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), criteria.fromDate().atStartOfDay()));
            }
            if (criteria.toDate() != null) {
                predicates.add(cb.lessThan(root.get("createdAt"), criteria.toDate().plusDays(1).atStartOfDay()));
            }
            if (criteria.keyword() != null && !criteria.keyword().isBlank()) {
                String pattern = "%" + criteria.keyword().trim().toLowerCase(Locale.ROOT) + "%";
                Subquery<Long> customers = query.subquery(Long.class);
                Root<CustomerProfile> customer = customers.from(CustomerProfile.class);
                customers.select(customer.get("customerId")).where(cb.or(
                        cb.like(cb.lower(customer.get("fullName")), pattern),
                        cb.like(customer.get("phone"), pattern),
                        cb.like(cb.lower(customer.get("email")), pattern)));
                Subquery<Integer> couples = query.subquery(Integer.class);
                Root<Couple> couple = couples.from(Couple.class);
                couples.select(couple.get("coupleId")).where(cb.like(cb.lower(couple.get("coupleName")), pattern));
                Subquery<Long> products = query.subquery(Long.class);
                Root<Product> product = products.from(Product.class);
                products.select(product.get("productId")).where(cb.like(cb.lower(product.get("productName")), pattern));

                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("requestCode")), pattern),
                        root.get("customerId").in(customers),
                        root.get("coupleId").in(couples),
                        root.get("productId").in(products)));
            }
            if (criteria.queue() != null) {
                predicates.add(cb.equal(root.get("status"), CustomRequestStatus.APPROVED));
                Subquery<Long> invoices = query.subquery(Long.class);
                Root<Invoice> invoice = invoices.from(Invoice.class);
                if (criteria.queue() == Queue.READY_TO_PRINT) {
                    invoices.select(invoice.get("invoiceId")).where(invoice.get("invoiceStatus").in(INVOICE_PRINTABLE));
                    predicates.add(root.get("invoiceId").in(invoices));
                } else {
                    invoices.select(invoice.get("invoiceId")).where(invoice.get("invoiceStatus").in(INVOICE_NOT_IN_EFFECT));
                    predicates.add(cb.or(cb.isNull(root.get("invoiceId")), root.get("invoiceId").in(invoices)));
                }
            }
            // load product with the page (one query instead of one per row)
            if (Long.class != query.getResultType() && long.class != query.getResultType()) {
                root.fetch("product", JoinType.LEFT);
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }
}
