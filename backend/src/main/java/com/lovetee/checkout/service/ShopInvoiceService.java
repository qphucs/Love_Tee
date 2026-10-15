package com.lovetee.checkout.service;

import com.lovetee.checkout.dto.AdminInvoiceDetailResponse;
import com.lovetee.checkout.dto.AdminInvoiceSearchCriteria;
import com.lovetee.checkout.dto.AdminInvoiceSummaryResponse;
import com.lovetee.checkout.dto.InvoiceStatusUpdateRequest;
import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.entity.InvoiceStatus;
import com.lovetee.checkout.repository.InvoiceRepository;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.PageResponse;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.staff.StaffProfileRepository;
import com.lovetee.staff.StoreAccessService;
import com.lovetee.staff.StoreAccessService.StoreTeamMember;
import com.lovetee.store.Store;
import com.lovetee.store.StoreRepository;
import com.lovetee.voucher.repository.InvoiceVoucherRepository;
import com.lovetee.common.search.KeywordSearch;
import com.lovetee.customer.entity.CustomerProfile;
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

import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Invoices seen by the shop (API contract 14.1 - 14.3), shared by the admin (/admin/invoices: every invoice, refunds)
 * and store staff (/staff/invoices: online orders and the POS invoices of their own store). The scope is applied in
 * the query and on every read or change; an invoice outside it answers 404 like a missing one.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ShopInvoiceService {

    private static final int MAX_PAGE_SIZE = 100;

    private final InvoiceRepository invoiceRepository;
    private final CustomerProfileRepository customerProfileRepository;
    private final StaffProfileRepository staffProfileRepository;
    private final StoreRepository storeRepository;
    private final InvoiceVoucherRepository invoiceVoucherRepository;
    private final InvoiceService invoiceService;
    private final InvoiceStatusService invoiceStatusService;
    private final StoreAccessService storeAccessService;

    public PageResponse<AdminInvoiceSummaryResponse> search(AuthenticatedUser user, AdminInvoiceSearchCriteria criteria,
                                                            int page, int size) {
        return search(user, criteria, page, size, null);
    }

    /** sort: createdAt | grandTotal | code with ,asc / ,desc (API v2); null = newest first. */
    public PageResponse<AdminInvoiceSummaryResponse> search(AuthenticatedUser user, AdminInvoiceSearchCriteria criteria,
                                                            int page, int size, String sort) {
        StoreTeamMember member = storeAccessService.memberOf(user);
        PageRequest pageRequest = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE),
                sortOf(sort).and(Sort.by(Sort.Direction.DESC, "invoiceId")));
        Page<Invoice> result = invoiceRepository.findAll(matching(criteria, member), pageRequest);
        Map<Integer, String> storeNames = storeRepository.findAllById(result.getContent().stream()
                        .map(Invoice::getStoreId).filter(Objects::nonNull).collect(Collectors.toSet()))
                .stream().collect(Collectors.toMap(Store::getStoreId, Store::getStoreName));
        Map<Long, String> customerCodes = customerProfileRepository.findAllById(result.getContent().stream()
                        .map(Invoice::getCustomerId).filter(Objects::nonNull).collect(Collectors.toSet()))
                .stream().collect(Collectors.toMap(CustomerProfile::getCustomerId, CustomerProfile::getCustomerCode));
        return PageResponse.from(result, invoice -> toSummary(invoice, storeNames, customerCodes));
    }

    private static Sort sortOf(String sort) {
        if (sort == null || sort.isBlank()) {
            return Sort.by(Sort.Direction.DESC, "createdAt");
        }
        String[] parts = sort.split(",");
        Sort.Direction direction = parts.length > 1 && parts[1].trim().equalsIgnoreCase("asc") ? Sort.Direction.ASC : Sort.Direction.DESC;
        String property = switch (parts[0].trim()) {
            case "grandTotal" -> "grandTotal";
            case "code" -> "invoiceCode";
            default -> "createdAt";
        };
        return Sort.by(direction, property);
    }

    public AdminInvoiceDetailResponse getInvoice(AuthenticatedUser user, Long invoiceId) {
        StoreTeamMember member = storeAccessService.memberOf(user);
        Invoice invoice = invoiceRepository.findById(invoiceId)
                .filter(found -> inScope(found, member))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy hóa đơn #" + invoiceId));
        return toDetail(invoice, member);
    }

    @Transactional
    public AdminInvoiceDetailResponse changeStatus(AuthenticatedUser user, Long invoiceId, InvoiceStatusUpdateRequest request) {
        StoreTeamMember member = storeAccessService.memberOf(user);
        Invoice invoice = invoiceStatusService.lockInvoice(invoiceId);
        if (!inScope(invoice, member)) {
            throw new ResourceNotFoundException("Không tìm thấy hóa đơn #" + invoiceId);
        }
        invoiceStatusService.changeStatusByShop(invoice, new InvoiceStatusService.ShopChange(request.getInvoiceStatus(),
                request.getNote(), request.getCarrierName(), request.getTrackingCode()), user.accountId(), member.isAdmin());
        return toDetail(invoice, member);
    }

    /** Admin: everything. Staff: online orders and the POS invoices of their own store. */
    static boolean inScope(Invoice invoice, StoreTeamMember member) {
        return member.isAdmin() || !invoice.isPos() || Objects.equals(invoice.getStoreId(), member.storeId());
    }

    public AdminInvoiceDetailResponse toDetail(Invoice invoice, StoreTeamMember member) {
        AdminInvoiceDetailResponse.Customer customer = invoice.getCustomerId() == null ? null
                : customerProfileRepository.findById(invoice.getCustomerId())
                        .map(profile -> new AdminInvoiceDetailResponse.Customer(profile.getCustomerId(),
                                profile.getCustomerCode(), profile.getFullName(), profile.getPhone(), profile.getEmail()))
                        .orElse(null);
        AdminInvoiceDetailResponse.Store store = invoice.getStoreId() == null ? null
                : storeRepository.findById(invoice.getStoreId())
                        .map(found -> new AdminInvoiceDetailResponse.Store(found.getStoreId(), found.getStoreCode(),
                                found.getStoreName(), found.getAddress(), found.getPhone()))
                        .orElse(null);
        AdminInvoiceDetailResponse.Seller seller = invoice.getSellerStaffId() == null ? null
                : staffProfileRepository.findById(invoice.getSellerStaffId())
                        .map(staff -> new AdminInvoiceDetailResponse.Seller(staff.getStaffId(), staff.getStaffCode(),
                                staff.getFullName()))
                        .orElse(null);
        List<AdminInvoiceDetailResponse.Voucher> vouchers = invoiceVoucherRepository
                .findByInvoiceId(invoice.getInvoiceId().intValue()).stream()
                .map(used -> new AdminInvoiceDetailResponse.Voucher(used.getVoucher().getCode(), used.getVoucher().getTitle(),
                        used.getVoucher().getDiscountType(), used.getDiscountAmount()))
                .toList();
        List<AdminInvoiceDetailResponse.Payment> payments = invoice.getTransactions().stream()
                .map(payment -> new AdminInvoiceDetailResponse.Payment(payment.getPaymentTransactionId(),
                        payment.getPaymentMethod(), payment.getAmount(), payment.getCashGiven(), payment.getChangeAmount(),
                        payment.getStatus(), payment.getPaidAt(), payment.getTransactionNote()))
                .toList();
        List<AdminInvoiceDetailResponse.StatusOption> next = InvoiceStatus.fromCode(invoice.getInvoiceStatus())
                .map(status -> InvoiceStatusPolicy.nextStatuses(status, invoice.isPos(), member.isAdmin()))
                .orElse(List.of())
                .stream()
                .map(status -> new AdminInvoiceDetailResponse.StatusOption(status.getCode(), status.getLabel(),
                        InvoiceStatusPolicy.needsShipment(status),
                        status == InvoiceStatus.CANCELLED || status == InvoiceStatus.REFUNDED))
                .toList();
        return AdminInvoiceDetailResponse.builder()
                .invoice(invoiceService.toDetailResponse(invoice))
                .customer(customer)
                .store(store)
                .seller(seller)
                .shiftId(invoice.getShiftId())
                .vouchers(vouchers)
                .payments(payments)
                .allowedNextStatuses(next)
                .build();
    }

    private static AdminInvoiceSummaryResponse toSummary(Invoice invoice, Map<Integer, String> storeNames,
                                                         Map<Long, String> customerCodes) {
        String name = invoice.getReceiverName() != null ? invoice.getReceiverName() : invoice.getBuyerName();
        String phone = invoice.getReceiverPhone() != null ? invoice.getReceiverPhone() : invoice.getBuyerPhone();
        return AdminInvoiceSummaryResponse.builder()
                .invoiceId(invoice.getInvoiceId())
                .invoiceCode(invoice.getInvoiceCode())
                .invoiceChannel(invoice.getInvoiceChannel())
                .storeId(invoice.getStoreId())
                .storeName(invoice.getStoreId() == null ? null : storeNames.get(invoice.getStoreId()))
                .customerName(name)
                .customerPhone(phone)
                .customerCode(invoice.getCustomerId() == null ? null : customerCodes.get(invoice.getCustomerId()))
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

    private static Specification<Invoice> matching(AdminInvoiceSearchCriteria criteria, StoreTeamMember member) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (member.isAdmin()) {
                if (criteria.getStoreId() != null) {
                    predicates.add(cb.equal(root.get("storeId"), criteria.getStoreId()));
                }
            } else {
                predicates.add(cb.or(cb.equal(root.get("invoiceChannel"), "online"),
                        cb.and(cb.equal(root.get("invoiceChannel"), "pos"), cb.equal(root.get("storeId"), member.storeId()))));
            }
            if (hasText(criteria.getKeyword())) {
                // invoice code, buyer / receiver name and phone, customer code
                Subquery<Long> customers = query.subquery(Long.class);
                Root<CustomerProfile> customer = customers.from(CustomerProfile.class);
                customers.select(customer.get("customerId"))
                        .where(KeywordSearch.anyContains(cb, criteria.getKeyword(), customer.get("customerCode")));
                predicates.add(cb.or(
                        KeywordSearch.anyContains(cb, criteria.getKeyword(), root.get("invoiceCode"), root.get("buyerName"),
                                root.get("buyerPhone"), root.get("receiverName"), root.get("receiverPhone")),
                        root.get("customerId").in(customers)));
            }
            if (hasText(criteria.getCustomerPhone())) {
                predicates.add(KeywordSearch.anyContains(cb, criteria.getCustomerPhone(),
                        root.get("receiverPhone"), root.get("buyerPhone")));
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
