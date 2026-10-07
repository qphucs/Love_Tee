package com.lovetee.checkout.service;

import com.lovetee.checkout.dto.AdminInvoiceDetailResponse;
import com.lovetee.checkout.dto.AdminInvoiceSearchCriteria;
import com.lovetee.checkout.dto.AdminInvoiceSummaryResponse;
import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.entity.InvoiceStatus;
import com.lovetee.checkout.repository.InvoiceRepository;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.PageResponse;
import com.lovetee.customer.repository.CustomerProfileRepository;
import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Admin invoice list / detail / status change (API contract 14.1 - 14.3). */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AdminInvoiceService {

    private static final int MAX_PAGE_SIZE = 100;

    private final InvoiceRepository invoiceRepository;
    private final CustomerProfileRepository customerProfileRepository;
    private final InvoiceService invoiceService;
    private final InvoiceStatusService invoiceStatusService;

    public PageResponse<AdminInvoiceSummaryResponse> searchInvoices(AdminInvoiceSearchCriteria criteria, int page, int size) {
        PageRequest pageRequest = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE),
                Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by(Sort.Direction.DESC, "invoiceId")));
        return PageResponse.from(invoiceRepository.findAll(matching(criteria), pageRequest), this::toSummary);
    }

    public AdminInvoiceDetailResponse getInvoice(Long invoiceId) {
        Invoice invoice = invoiceRepository.findById(invoiceId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy hóa đơn #" + invoiceId));
        return toDetail(invoice);
    }

    @Transactional
    public AdminInvoiceDetailResponse changeStatus(Long invoiceId, String invoiceStatus, String note, Integer actorAccountId) {
        Invoice invoice = invoiceStatusService.changeStatusByStaff(invoiceId, invoiceStatus, note, actorAccountId);
        return toDetail(invoice);
    }

    private AdminInvoiceDetailResponse toDetail(Invoice invoice) {
        AdminInvoiceDetailResponse.Customer customer = invoice.getCustomerId() == null ? null
                : customerProfileRepository.findById(invoice.getCustomerId())
                        .map(profile -> new AdminInvoiceDetailResponse.Customer(profile.getCustomerId(),
                                profile.getCustomerCode(), profile.getFullName(), profile.getPhone(), profile.getEmail()))
                        .orElse(null);
        List<AdminInvoiceDetailResponse.StatusOption> next = InvoiceStatus.fromCode(invoice.getInvoiceStatus())
                .map(InvoiceStatusPolicy::nextStatuses)
                .orElse(List.of())
                .stream()
                .map(status -> new AdminInvoiceDetailResponse.StatusOption(status.getCode(), status.getLabel()))
                .toList();
        return AdminInvoiceDetailResponse.builder()
                .invoice(invoiceService.toDetailResponse(invoice))
                .customer(customer)
                .allowedNextStatuses(next)
                .build();
    }

    private AdminInvoiceSummaryResponse toSummary(Invoice invoice) {
        String name = invoice.getReceiverName() != null ? invoice.getReceiverName() : invoice.getBuyerName();
        String phone = invoice.getReceiverPhone() != null ? invoice.getReceiverPhone() : invoice.getBuyerPhone();
        return AdminInvoiceSummaryResponse.builder()
                .invoiceId(invoice.getInvoiceId())
                .invoiceCode(invoice.getInvoiceCode())
                .invoiceChannel(invoice.getInvoiceChannel())
                .customerName(name)
                .customerPhone(phone)
                .itemCount(invoice.getDetails().stream().mapToInt(detail -> detail.getQuantity()).sum())
                .hasCustomItems(invoice.getDetails().stream().anyMatch(detail -> detail.getCustomRequestId() != null))
                .grandTotal(invoice.getGrandTotal())
                .invoiceStatus(invoice.getInvoiceStatus())
                .invoiceStatusLabel(InvoiceStatus.fromCode(invoice.getInvoiceStatus())
                        .map(InvoiceStatus::getLabel).orElse(invoice.getInvoiceStatus()))
                .paymentStatus(invoice.getPaymentStatus())
                .shippingStatus(invoice.getShippingStatus())
                .createdAt(invoice.getCreatedAt())
                .build();
    }

    private static Specification<Invoice> matching(AdminInvoiceSearchCriteria criteria) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (hasText(criteria.getKeyword())) {
                predicates.add(cb.like(cb.lower(root.get("invoiceCode")),
                        "%" + criteria.getKeyword().trim().toLowerCase(Locale.ROOT) + "%"));
            }
            if (hasText(criteria.getCustomerPhone())) {
                String phone = "%" + criteria.getCustomerPhone().trim() + "%";
                predicates.add(cb.or(cb.like(root.get("receiverPhone"), phone), cb.like(root.get("buyerPhone"), phone)));
            }
            if (hasText(criteria.getInvoiceStatus())) {
                predicates.add(cb.equal(root.get("invoiceStatus"), criteria.getInvoiceStatus().trim()));
            }
            if (hasText(criteria.getPaymentStatus())) {
                predicates.add(cb.equal(root.get("paymentStatus"), criteria.getPaymentStatus().trim()));
            }
            if (hasText(criteria.getInvoiceChannel())) {
                predicates.add(cb.equal(root.get("invoiceChannel"), criteria.getInvoiceChannel().trim()));
            }
            if (criteria.getFromDate() != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), criteria.getFromDate().atStartOfDay()));
            }
            if (criteria.getToDate() != null) {
                predicates.add(cb.lessThan(root.get("createdAt"), criteria.getToDate().plusDays(1).atStartOfDay()));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }
}
