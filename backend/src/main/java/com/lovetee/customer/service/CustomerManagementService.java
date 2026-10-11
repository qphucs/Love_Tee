package com.lovetee.customer.service;

import com.lovetee.account.Account;
import com.lovetee.account.AccountRepository;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.FieldErrorResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.Paging;
import com.lovetee.couple.entity.Couple;
import com.lovetee.couple.repository.CoupleRepository;
import com.lovetee.customer.dto.CustomerDtos.*;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerAddressRepository;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.customer.repository.CustomerQuery;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.staff.StoreAccessService;
import com.lovetee.staff.StoreAccessService.StoreTeamMember;
import com.lovetee.voucher.service.VoucherService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.UUID;

/**
 * Customers for the store team and the admin: search with totals, detail (addresses, usable vouchers, couple,
 * invoices page by page), create a customer without an account, correct the data. Store staff correct name and phone
 * only and see the totals / invoices of their scope (online orders + POS of their store); the admin also edits email
 * (customers without an account), gender and date of birth, and locks customers. Nothing is deleted; points are never
 * edited by hand. Phones and emails are unique. The code is generated: CUS + 6 digits of the id.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class CustomerManagementService {

    private final CustomerProfileRepository customerProfileRepository;
    private final CustomerAddressRepository addressRepository;
    private final AccountRepository accountRepository;
    private final CoupleRepository coupleRepository;
    private final CustomerQuery customerQuery;
    private final StoreAccessService storeAccessService;
    private final VoucherService voucherService;

    /** keyword: code, name, phone, email; status: active | blocked; type: online | counter; sort: code|name|createdAt|orders|spent|points. */
    @Transactional(readOnly = true)
    public PageResponse<CustomerSummary> search(AuthenticatedUser user, String keyword, String status, String type,
                                                String sort, int page, int size) {
        StoreTeamMember member = storeAccessService.memberOf(user);
        CustomerQuery.Criteria criteria = new CustomerQuery.Criteria(keyword, status, type, sort, scopeOf(member));
        int pageSize = Paging.size(size);
        int pageIndex = Paging.page(page);
        return PageResponse.of(customerQuery.search(criteria, pageIndex * pageSize, pageSize), pageIndex, pageSize,
                customerQuery.count(criteria));
    }

    @Transactional(readOnly = true)
    public CustomerDetail detail(AuthenticatedUser user, Long customerId) {
        StoreTeamMember member = storeAccessService.memberOf(user);
        CustomerProfile profile = find(customerId);
        CustomerSummary summary = summaryOf(profile.getCustomerId(), member);
        List<CustomerAddressView> addresses = addressRepository.findByCustomerIdOrderByIsDefaultDescAddressIdAsc(customerId)
                .stream().map(address -> new CustomerAddressView(address.getAddressId(), address.getRecipientName(),
                        address.getPhone(), address.getStreetAddress(), Boolean.TRUE.equals(address.getIsDefault())))
                .toList();
        List<CustomerVoucherView> vouchers = voucherService.getMyVouchers(customerId.intValue(), "available").stream()
                .map(voucher -> new CustomerVoucherView(voucher.customerVoucherId(), voucher.code(), voucher.title(),
                        voucher.summary(), voucher.source(), voucher.sharedWithCouple(), voucher.expiresAt()))
                .toList();
        return new CustomerDetail(summary, addresses, vouchers, coupleOf(customerId.intValue()));
    }

    /** Invoices of the customer the viewer may see (staff: online orders and the POS invoices of their store). */
    @Transactional(readOnly = true)
    public PageResponse<CustomerInvoice> invoices(AuthenticatedUser user, Long customerId, int page, int size) {
        StoreTeamMember member = storeAccessService.memberOf(user);
        find(customerId);
        int pageSize = Paging.size(size);
        int pageIndex = Paging.page(page);
        Integer scope = scopeOf(member);
        return PageResponse.of(customerQuery.invoices(customerId, scope, pageIndex * pageSize, pageSize), pageIndex,
                pageSize, customerQuery.countInvoices(customerId, scope));
    }

    /** A customer without an account (met at the counter, or added by the admin). */
    public CustomerSummary create(AuthenticatedUser user, CreateRequest request) {
        StoreTeamMember member = storeAccessService.memberOf(user);
        String phone = request.getPhone().trim();
        ensurePhoneFree(phone, null);
        String email = normalizeEmail(request.getEmail());
        ensureEmailFree(email, null);
        // customer_code is NOT NULL UNIQUE: saved with a temporary code first, then derived from the id
        CustomerProfile profile = customerProfileRepository.saveAndFlush(CustomerProfile.builder()
                .customerCode("TMP-" + UUID.randomUUID())
                .fullName(request.getFullName().trim())
                .phone(phone)
                .email(email)
                .gender(blankToNull(request.getGender()))
                .dob(request.getDob())
                .build());
        profile.setCustomerCode(String.format("CUS%06d", profile.getCustomerId()));
        customerProfileRepository.saveAndFlush(profile);
        log.info("Account {} created customer {} ({})", user.accountId(), profile.getCustomerCode(), phone);
        return summaryOf(profile.getCustomerId(), member);
    }

    public CustomerSummary update(AuthenticatedUser user, Long customerId, UpdateRequest request) {
        StoreTeamMember member = storeAccessService.memberOf(user);
        CustomerProfile profile = find(customerId);
        String phone = request.getPhone().trim();
        ensurePhoneFree(phone, customerId);
        profile.setFullName(request.getFullName().trim());
        profile.setPhone(phone);
        if (member.isAdmin()) {
            String email = normalizeEmail(request.getEmail());
            if (!Objects.equals(email, profile.getEmail())) {
                if (profile.getAccountId() != null) {
                    throw new BadRequestException("Email của khách có tài khoản là email đăng nhập, không sửa ở đây",
                            List.of(new FieldErrorResponse("email", "Không sửa email đăng nhập của khách có tài khoản")));
                }
                ensureEmailFree(email, customerId);
                profile.setEmail(email);
            }
            profile.setGender(blankToNull(request.getGender()));
            profile.setDob(request.getDob());
        }
        customerProfileRepository.saveAndFlush(profile);
        return summaryOf(customerId, member);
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
        customerProfileRepository.saveAndFlush(profile);
        return summaryOf(customerId, null);
    }

    // ---------------------------------------------------------------- helpers

    private CustomerCoupleView coupleOf(Integer customerId) {
        Couple couple = coupleRepository.findActiveCoupleOfCustomer(customerId)
                .or(() -> coupleRepository.findPendingOwnedBy(customerId).stream().findFirst())
                .or(() -> coupleRepository.findInvitationsFor(customerId).stream().findFirst())
                .orElse(null);
        if (couple == null) {
            return null;
        }
        Integer partnerId = customerId.equals(couple.getOwnerCustomerId())
                ? (couple.getPartnerCustomerId() != null ? couple.getPartnerCustomerId() : couple.getInvitedCustomerId())
                : couple.getOwnerCustomerId();
        CustomerProfile partner = partnerId == null ? null : customerProfileRepository.findById(partnerId.longValue()).orElse(null);
        return new CustomerCoupleView(couple.getCoupleId(), couple.getCoupleName(), couple.getStatus(),
                partner == null ? couple.getInvitedPhone() : partner.getFullName(),
                partner == null ? null : partner.getCustomerCode(), couple.getSharedPoints(), couple.getPairedAt());
    }

    private CustomerSummary summaryOf(Long customerId, StoreTeamMember member) {
        return customerQuery.findOne(customerId, member == null ? null : scopeOf(member))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy khách hàng #" + customerId));
    }

    /** null for the admin (every invoice), the store of a staff member otherwise. */
    private static Integer scopeOf(StoreTeamMember member) {
        return member.isAdmin() ? null : member.storeId();
    }

    private void ensurePhoneFree(String phone, Long customerId) {
        boolean taken = customerId == null ? customerProfileRepository.existsByPhone(phone)
                : customerProfileRepository.existsByPhoneAndCustomerIdNot(phone, customerId);
        if (taken) {
            throw new BadRequestException("Số điện thoại đã thuộc về khách hàng khác",
                    List.of(new FieldErrorResponse("phone", "Số điện thoại đã thuộc về khách hàng khác")));
        }
    }

    /** An email belongs to one customer and is never the sign-in email of another account. */
    private void ensureEmailFree(String email, Long customerId) {
        if (email == null) {
            return;
        }
        boolean taken = (customerId == null ? customerProfileRepository.existsByEmail(email)
                : customerProfileRepository.existsByEmailAndCustomerIdNot(email, customerId))
                || accountRepository.existsByEmail(email);
        if (taken) {
            throw new BadRequestException("Email đã được sử dụng", List.of(new FieldErrorResponse("email", "Email đã được sử dụng")));
        }
    }

    private CustomerProfile find(Long customerId) {
        return customerProfileRepository.findById(customerId)
                .filter(profile -> profile.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy khách hàng #" + customerId));
    }

    private static String normalizeEmail(String email) {
        return email == null || email.isBlank() ? null : email.trim().toLowerCase(Locale.ROOT);
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
