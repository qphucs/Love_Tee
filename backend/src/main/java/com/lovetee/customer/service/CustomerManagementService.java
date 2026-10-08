package com.lovetee.customer.service;

import com.lovetee.account.Account;
import com.lovetee.account.AccountRepository;
import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.repository.InvoiceRepository;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.FieldErrorResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.customer.dto.CustomerDtos.*;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.staff.StoreAccessService;
import com.lovetee.staff.StoreAccessService.StoreTeamMember;
import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/**
 * Customers for the store team and the admin: search, detail with invoice history, create a counter customer (no
 * account), correct name / phone. Locking a customer is admin only. Phones are unique.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class CustomerManagementService {

    private static final int MAX_PAGE_SIZE = 100;
    private static final int HISTORY_SIZE = 20;

    private final CustomerProfileRepository customerProfileRepository;
    private final AccountRepository accountRepository;
    private final InvoiceRepository invoiceRepository;
    private final StoreAccessService storeAccessService;

    /** keyword: name, phone or customer code (contains). */
    @Transactional(readOnly = true)
    public PageResponse<CustomerSummary> search(AuthenticatedUser user, String keyword, int page, int size) {
        storeAccessService.memberOf(user);
        String pattern = keyword == null || keyword.isBlank() ? null : "%" + keyword.trim().toLowerCase(Locale.ROOT) + "%";
        return PageResponse.from(customerProfileRepository.search(pattern, PageRequest.of(Math.max(page, 0),
                Math.min(Math.max(size, 1), MAX_PAGE_SIZE), Sort.by(Sort.Direction.DESC, "customerId"))), this::toSummary);
    }

    /** Detail and the invoices the viewer may see (staff: online orders and the POS invoices of their store). */
    @Transactional(readOnly = true)
    public CustomerDetail detail(AuthenticatedUser user, Long customerId) {
        StoreTeamMember member = storeAccessService.memberOf(user);
        CustomerProfile profile = find(customerId);
        Specification<Invoice> visible = visibleInvoicesOf(customerId, member);
        List<Invoice> all = invoiceRepository.findAll(visible, Sort.by(Sort.Direction.DESC, "createdAt", "invoiceId"));
        List<Invoice> inEffect = all.stream()
                .filter(invoice -> !"cancelled".equals(invoice.getInvoiceStatus()) && !"refunded".equals(invoice.getInvoiceStatus()))
                .toList();
        BigDecimal spent = inEffect.stream().map(Invoice::getGrandTotal).reduce(BigDecimal.ZERO, BigDecimal::add);
        List<CustomerInvoice> history = all.stream().limit(HISTORY_SIZE)
                .map(invoice -> new CustomerInvoice(invoice.getInvoiceId(), invoice.getInvoiceCode(),
                        invoice.getInvoiceChannel(), invoice.getInvoiceStatus(), invoice.getPaymentStatus(),
                        invoice.getGrandTotal(), invoice.getCreatedAt()))
                .toList();
        return new CustomerDetail(toSummary(profile), profile.getGender(), profile.getDob(), inEffect.size(), spent, history);
    }

    /** A customer met at the counter: profile without an account (customer_code CUS000xxx from the id). */
    public CustomerSummary create(AuthenticatedUser user, CreateRequest request) {
        storeAccessService.memberOf(user);
        String phone = request.getPhone().trim();
        ensurePhoneFree(phone, null);
        String email = request.getEmail() == null || request.getEmail().isBlank() ? null
                : request.getEmail().trim().toLowerCase(Locale.ROOT);
        if (email != null && customerProfileRepository.existsByEmail(email)) {
            throw new BadRequestException("Email đã được sử dụng", List.of(new FieldErrorResponse("email", "Email đã được sử dụng")));
        }
        // customer_code is NOT NULL UNIQUE: saved with a temporary code first, then derived from the id
        CustomerProfile profile = customerProfileRepository.saveAndFlush(CustomerProfile.builder()
                .customerCode("TMP-" + UUID.randomUUID())
                .fullName(request.getFullName().trim())
                .phone(phone)
                .email(email)
                .gender(request.getGender() == null || request.getGender().isBlank() ? null : request.getGender())
                .build());
        profile.setCustomerCode(String.format("CUS%06d", profile.getCustomerId()));
        log.info("Account {} created customer {} ({})", user.accountId(), profile.getCustomerCode(), phone);
        return toSummary(customerProfileRepository.save(profile));
    }

    public CustomerSummary update(AuthenticatedUser user, Long customerId, UpdateRequest request) {
        storeAccessService.memberOf(user);
        CustomerProfile profile = find(customerId);
        String phone = request.getPhone().trim();
        ensurePhoneFree(phone, customerId);
        profile.setFullName(request.getFullName().trim());
        profile.setPhone(phone);
        return toSummary(customerProfileRepository.save(profile));
    }

    /** Admin: lock or unlock; the customer's account (if any) follows, a locked account cannot sign in. */
    public CustomerSummary setStatus(Long customerId, String status) {
        CustomerProfile profile = find(customerId);
        profile.setStatus(status);
        if (profile.getAccountId() != null) {
            accountRepository.findById(profile.getAccountId()).ifPresent((Account account) -> {
                if (!"deleted".equals(account.getStatus())) {
                    account.setStatus(status);
                    accountRepository.save(account);
                }
            });
        }
        return toSummary(customerProfileRepository.save(profile));
    }

    private void ensurePhoneFree(String phone, Long customerId) {
        boolean taken = customerId == null ? customerProfileRepository.existsByPhone(phone)
                : customerProfileRepository.existsByPhoneAndCustomerIdNot(phone, customerId);
        if (taken) {
            throw new BadRequestException("Số điện thoại đã thuộc về khách hàng khác",
                    List.of(new FieldErrorResponse("phone", "Số điện thoại đã thuộc về khách hàng khác")));
        }
    }

    private CustomerProfile find(Long customerId) {
        return customerProfileRepository.findById(customerId)
                .filter(profile -> profile.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy khách hàng #" + customerId));
    }

    private static Specification<Invoice> visibleInvoicesOf(Long customerId, StoreTeamMember member) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("customerId"), customerId));
            if (!member.isAdmin()) {
                predicates.add(cb.or(cb.equal(root.get("invoiceChannel"), "online"),
                        cb.equal(root.get("storeId"), member.storeId())));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    private CustomerSummary toSummary(CustomerProfile profile) {
        return new CustomerSummary(profile.getCustomerId(), profile.getCustomerCode(), profile.getFullName(),
                profile.getPhone(), profile.getEmail(), profile.getTotalPoints(), profile.getStatus(),
                profile.getAccountId() != null, profile.getCreatedAt());
    }
}
