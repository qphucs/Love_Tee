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
import com.lovetee.shop.StoreInfo;
import com.lovetee.shop.StoreSettingsService;
import com.lovetee.staff.StaffAccessService;
import com.lovetee.staff.StaffAccessService.StaffMember;
import com.lovetee.voucher.repository.InvoiceVoucherRepository;
import com.lovetee.common.search.KeywordSearch;
import com.lovetee.customer.entity.CustomerProfile;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Order;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Invoices seen by the shop (API contract 14.1 - 14.3), shared by the admin (/admin/invoices) and the staff
 * (/staff/invoices). There is one shop, so both see every online order and every counter invoice; only the admin may
 * refund (InvoiceStatusPolicy).
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ShopInvoiceService {

    private static final int MAX_PAGE_SIZE = 100;

    private final InvoiceRepository invoiceRepository;
    private final CustomerProfileRepository customerProfileRepository;
    private final StaffProfileRepository staffProfileRepository;
    private final InvoiceVoucherRepository invoiceVoucherRepository;
    private final InvoiceService invoiceService;
    private final InvoiceStatusService invoiceStatusService;
    private final StaffAccessService staffAccessService;
    private final StoreSettingsService storeSettingsService;
    private final com.lovetee.couple.service.CoupleLoveNote coupleLoveNote;
    private final com.lovetee.pos.repository.PosReturnRepository returnRepository;
    private final com.lovetee.returnrequest.ReturnRequestRepository returnRequests;

    @PersistenceContext
    private EntityManager entityManager;

    public PageResponse<AdminInvoiceSummaryResponse> search(AuthenticatedUser user, AdminInvoiceSearchCriteria criteria,
                                                            int page, int size) {
        return search(user, criteria, page, size, null);
    }

    /** sort: createdAt | grandTotal | code with ,asc / ,desc (API v2); null = newest first. */
    public PageResponse<AdminInvoiceSummaryResponse> search(AuthenticatedUser user, AdminInvoiceSearchCriteria criteria,
                                                            int page, int size, String sort) {
        StaffMember member = staffAccessService.memberOf(user);
        if (!member.isAdmin()) {
            criteria.setSellerStaffId(member.staffId() == null ? -1 : member.staffId());
        }
        PageRequest pageRequest = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE));
        Specification<Invoice> spec = matching(criteria);
        // the page of ids first, then its rows: sorting whole invoice rows (addresses, notes) asks SQL Server for a
        // memory grant it may have to wait ~25s for when the machine is short of RAM; sorting the ids needs almost none
        List<Long> pageIds = pageIds(spec, sort, pageRequest);
        Map<Long, Invoice> byId = invoiceRepository.findAllById(pageIds).stream()
                .collect(Collectors.toMap(Invoice::getInvoiceId, Function.identity()));
        List<Invoice> rows = pageIds.stream().map(byId::get).filter(Objects::nonNull).toList();
        long total = pageIds.size() < pageRequest.getPageSize() && (pageRequest.getPageNumber() == 0 || !pageIds.isEmpty())
                ? pageRequest.getOffset() + pageIds.size()
                : invoiceRepository.count(spec);
        Page<Invoice> result = new PageImpl<>(rows, pageRequest, total);
        Map<Long, String> customerCodes = customerProfileRepository.findAllById(result.getContent().stream()
                        .map(Invoice::getCustomerId).filter(Objects::nonNull).collect(Collectors.toSet()))
                .stream().collect(Collectors.toMap(CustomerProfile::getCustomerId, CustomerProfile::getCustomerCode));
        // one query for the counter returns of the page (no query at all when the page is empty)
        Set<Integer> ids = result.getContent().stream().map(invoice -> invoice.getInvoiceId().intValue()).collect(Collectors.toSet());
        Map<Long, BigDecimal> returned = new HashMap<>();
        if (!ids.isEmpty()) {
            returnRepository.returnedValuesOf(ids)
                    .forEach(row -> returned.put(((Number) row[0]).longValue(), (BigDecimal) row[1]));
        }
        return PageResponse.from(result, invoice -> {
            AdminInvoiceSummaryResponse summary = toSummary(invoice, customerCodes);
            summary.setReturnedAmount(returned.get(invoice.getInvoiceId()));
            return summary;
        });
    }

    /**
     * Ids of one page. No sort asked: "Chờ xác nhận" invoices first, then the newest, then the id; a chosen sort
     * (createdAt | grandTotal | code with ,asc / ,desc) is used as it is, the id breaking ties.
     */
    private List<Long> pageIds(Specification<Invoice> spec, String sort, PageRequest pageRequest) {
        CriteriaBuilder builder = entityManager.getCriteriaBuilder();
        CriteriaQuery<Long> query = builder.createQuery(Long.class);
        Root<Invoice> root = query.from(Invoice.class);
        Predicate where = spec.toPredicate(root, query, builder);
        query.select(root.get("invoiceId"));
        if (where != null) {
            query.where(where);
        }
        List<Order> orders = new ArrayList<>();
        if (sort == null || sort.isBlank()) {
            orders.add(builder.asc(builder.<Integer>selectCase()
                    .when(builder.equal(root.get("invoiceStatus"), "pending"), 0)
                    .otherwise(1)));
            orders.add(builder.desc(root.get("createdAt")));
        } else {
            sortOf(sort).forEach(order -> orders.add(order.isAscending()
                    ? builder.asc(root.get(order.getProperty())) : builder.desc(root.get(order.getProperty()))));
        }
        orders.add(builder.desc(root.get("invoiceId")));
        query.orderBy(orders);
        return entityManager.createQuery(query)
                .setFirstResult((int) pageRequest.getOffset())
                .setMaxResults(pageRequest.getPageSize())
                .getResultList();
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
        StaffMember member = staffAccessService.memberOf(user);
        Invoice invoice = invoiceRepository.findById(invoiceId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy hóa đơn #" + invoiceId));
        requireVisible(member, invoice);
        return toDetail(invoice, member.isAdmin());
    }

    /**
     * What a staff member may open: every online order (they ship and complete them; only the admin confirms and
     * cancels) and the counter invoices they sold. Another staff member's counter invoice answers 404. The admin sees all.
     */
    private static void requireVisible(StaffMember member, Invoice invoice) {
        if (!member.isAdmin() && invoice.isPos() && !Objects.equals(invoice.getSellerStaffId(), member.staffId())) {
            throw new ResourceNotFoundException("Không tìm thấy hóa đơn #" + invoice.getInvoiceId());
        }
    }

    @Transactional
    public AdminInvoiceDetailResponse changeStatus(AuthenticatedUser user, Long invoiceId, InvoiceStatusUpdateRequest request) {
        StaffMember member = staffAccessService.memberOf(user);
        Invoice invoice = invoiceStatusService.lockInvoice(invoiceId);
        requireVisible(member, invoice);
        invoiceStatusService.changeStatusByShop(invoice, new InvoiceStatusService.ShopChange(request.getInvoiceStatus(),
                request.getNote(), request.getCarrierName(), request.getTrackingCode(),
                new InvoiceWalletPayments.RefundInstruction(request.getRefundMethod(), request.getRefundBankAccountId(),
                        request.getRefundTransferReference())), user.accountId(), member.isAdmin());
        return toDetail(invoice, member.isAdmin());
    }

    /** The shop checked its bank statement and received the transfer the online order waits for. */
    @Transactional
    public AdminInvoiceDetailResponse confirmPayment(AuthenticatedUser user, Long invoiceId, String transferReference,
                                                     java.math.BigDecimal receivedAmount) {
        StaffMember member = staffAccessService.memberOf(user);
        Invoice invoice = invoiceStatusService.lockInvoice(invoiceId);
        requireVisible(member, invoice);
        invoiceStatusService.confirmPayment(invoice, transferReference, receivedAmount, user.accountId());
        return toDetail(invoice, member.isAdmin());
    }

    /** admin: the refund button is offered only to the admin. */
    public AdminInvoiceDetailResponse toDetail(Invoice invoice, boolean admin) {
        AdminInvoiceDetailResponse.Customer customer = invoice.getCustomerId() == null ? null
                : customerProfileRepository.findById(invoice.getCustomerId())
                        .map(profile -> new AdminInvoiceDetailResponse.Customer(profile.getCustomerId(),
                                profile.getCustomerCode(), profile.getFullName(), profile.getPhone(), profile.getEmail()))
                        .orElse(null);
        StoreInfo shop = storeSettingsService.info();
        AdminInvoiceDetailResponse.Store store = new AdminInvoiceDetailResponse.Store(shop.storeName(), shop.address(),
                shop.phone(), shop.email(), shop.receiptFooter());
        AdminInvoiceDetailResponse.Seller seller = invoice.getSellerStaffId() == null ? null
                : staffProfileRepository.findById(invoice.getSellerStaffId())
                        .map(staff -> new AdminInvoiceDetailResponse.Seller(staff.getStaffId(), staff.getStaffCode(),
                                staff.getFullName()))
                        .orElse(null);
        List<AdminInvoiceDetailResponse.Voucher> vouchers = invoiceVoucherRepository
                .findByInvoiceId(invoice.getInvoiceId().intValue()).stream()
                .map(used -> new AdminInvoiceDetailResponse.Voucher(used.getVoucher().getCode(), used.getVoucher().getTitle(),
                        used.getVoucher().getDiscountType(), used.getDiscountAmount(), com.lovetee.voucher.service.VoucherDiscountCalculator.label(used.getVoucher())))
                .toList();
        List<AdminInvoiceDetailResponse.Payment> payments = invoice.getTransactions().stream()
                .map(payment -> new AdminInvoiceDetailResponse.Payment(payment.getPaymentTransactionId(),
                        payment.getPaymentMethod(), payment.getAmount(), payment.getCashGiven(), payment.getChangeAmount(),
                        payment.getStatus(), payment.getPaidAt(), payment.getTransactionNote()))
                .toList();
        List<AdminInvoiceDetailResponse.StatusOption> next = InvoiceStatus.fromCode(invoice.getInvoiceStatus())
                .map(status -> InvoiceStatusPolicy.nextStatuses(status, invoice.isPos(), admin))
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
                .shippingCarriers(java.util.Arrays.stream(ShippingCarrier.values())
                        .map(carrier -> new AdminInvoiceDetailResponse.ShippingCarrierOption(carrier.getCode(), carrier.getLabel()))
                        .toList())
                .loveNote(coupleLoveNote.forCustomer(invoice.getCustomerId()).orElse(null))
                .returns(returnsOf(invoice))
                .canReturnItems(admin && !invoice.isPos() && InvoiceStatus.COMPLETED.getCode().equals(invoice.getInvoiceStatus())
                        && invoice.getCompletedAt() != null && (!java.time.LocalDateTime.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh"))
                        .isAfter(invoice.getCompletedAt().plusDays(com.lovetee.pos.service.PosReturnService.RETURN_DAYS))
                        || returnRequests.existsByInvoiceIdAndStatus(invoice.getInvoiceId().intValue(), "approved"))
                        && returnRepository.returnedQuantities(invoice.getInvoiceId().intValue()).stream()
                        .mapToLong(row -> ((Number) row[1]).longValue()).sum()
                        < invoice.getDetails().stream().mapToLong(detail -> detail.getQuantity()).sum())
                .build();
    }

    /** The counter returns of the invoice, oldest first, each with its lines, who made it and the exchange invoice. */
    private List<AdminInvoiceDetailResponse.ReturnSummary> returnsOf(Invoice invoice) {
        List<com.lovetee.pos.entity.PosReturn> returns = returnRepository.findByInvoiceIdOrderByReturnIdAsc(invoice.getInvoiceId().intValue());
        if (returns.isEmpty()) {
            return List.of();
        }
        Map<Long, com.lovetee.checkout.entity.InvoiceDetail> details = new java.util.HashMap<>();
        invoice.getDetails().forEach(detail -> details.put(detail.getInvoiceDetailId(), detail));
        Map<Integer, String> staffNames = new java.util.HashMap<>();
        staffProfileRepository.findAllById(returns.stream().map(com.lovetee.pos.entity.PosReturn::getStaffId).distinct().toList())
                .forEach(staff -> staffNames.put(staff.getStaffId(), staff.getFullName()));
        return returns.stream().map(item -> new AdminInvoiceDetailResponse.ReturnSummary(item.getReturnCode(),
                item.getCreatedAt(), item.getReturnedValue(), item.getRefundAmount(), item.getRefundMethod(),
                item.getExchangeInvoiceId(), item.getReason(),
                staffNames.getOrDefault(item.getStaffId(), "Nhân viên #" + item.getStaffId()),
                item.getExchangeInvoiceId() == null ? null : invoiceRepository.findById(item.getExchangeInvoiceId().longValue())
                        .map(Invoice::getInvoiceCode).orElse(null),
                item.getLines().stream().map(line -> {
                    com.lovetee.checkout.entity.InvoiceDetail detail = details.get(line.getInvoiceDetailId());
                    return new AdminInvoiceDetailResponse.ReturnLine(line.getInvoiceDetailId(),
                            detail == null ? null : detail.getSkuSnapshot(), detail == null ? null : detail.getProductNameSnapshot(),
                            detail == null ? null : detail.getOptionSnapshot(), line.getQuantity(), line.getReturnedValue());
                }).toList())).toList();
    }

    private static AdminInvoiceSummaryResponse toSummary(Invoice invoice, Map<Long, String> customerCodes) {
        String name = invoice.getReceiverName() != null ? invoice.getReceiverName() : invoice.getBuyerName();
        String phone = invoice.getReceiverPhone() != null ? invoice.getReceiverPhone() : invoice.getBuyerPhone();
        return AdminInvoiceSummaryResponse.builder()
                .invoiceId(invoice.getInvoiceId())
                .invoiceCode(invoice.getInvoiceCode())
                .invoiceChannel(invoice.getInvoiceChannel())
                .customerName(name)
                .customerPhone(phone)
                .customerCode(invoice.getCustomerId() == null ? null : customerCodes.get(invoice.getCustomerId()))
                .itemCount(invoice.getDetails().stream().filter(detail -> !detail.gift()).mapToInt(detail -> detail.getQuantity()).sum())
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
            if (criteria.getSellerStaffId() != null) {
                // staff: every online order (they ship and complete them) and only their own counter invoices
                predicates.add(cb.or(cb.equal(root.get("invoiceChannel"), "online"),
                        cb.equal(root.get("sellerStaffId"), criteria.getSellerStaffId())));
            }
            String dateField = criteria.byCompletionDate() ? "completedAt" : "createdAt";
            if (criteria.getFromDate() != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get(dateField), criteria.getFromDate().atStartOfDay()));
            }
            if (criteria.getToDate() != null) {
                predicates.add(cb.lessThan(root.get(dateField), criteria.getToDate().plusDays(1).atStartOfDay()));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }
}
