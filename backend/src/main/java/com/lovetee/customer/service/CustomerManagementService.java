package com.lovetee.customer.service;

import com.lovetee.account.Account;
import com.lovetee.account.AccountRepository;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.FieldErrorResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.Paging;
import com.lovetee.couple.entity.Couple;
import com.lovetee.couple.entity.Milestone;
import com.lovetee.couple.repository.CoupleRepository;
import com.lovetee.couple.repository.MilestoneRepository;
import com.lovetee.couple.service.LoveDayCalculator;
import com.lovetee.customer.dto.CustomerDtos.*;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerAddressRepository;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.customer.repository.CustomerQuery;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.security.Roles;
import com.lovetee.staff.StaffAccessService;
import com.lovetee.staff.StaffAccessService.StaffMember;
import com.lovetee.voucher.service.VoucherService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.Period;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.UUID;

/**
 * Customers for the staff and the admin: search with totals, detail (addresses, usable vouchers, couple, invoices page
 * by page), create a customer without an account, correct the data. Staff correct name and phone only; the admin also
 * edits email (customers without an account), gender and date of birth, and locks customers (never the customer
 * profile of an admin account). Nothing is deleted; points are never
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
    private final MilestoneRepository milestoneRepository;
    private final LoveDayCalculator loveDayCalculator;
    private final CustomerQuery customerQuery;
    private final StaffAccessService staffAccessService;
    private final VoucherService voucherService;

    /** keyword: code, name, phone, email; status: active | blocked; type: online | counter; sort: code|name|createdAt|orders|spent|points. */
    @Transactional(readOnly = true)
    public PageResponse<CustomerSummary> search(AuthenticatedUser user, String keyword, String status, String type,
                                                String sort, int page, int size) {
        return search(user, keyword, status, type, null, sort, page, size);
    }

    /** couple: in_love | single (null = all). */
    @Transactional(readOnly = true)
    public PageResponse<CustomerSummary> search(AuthenticatedUser user, String keyword, String status, String type,
                                                String couple, String sort, int page, int size) {
        staffAccessService.memberOf(user);
        CustomerQuery.Criteria criteria = new CustomerQuery.Criteria(keyword, status, type, couple, sort);
        int pageSize = Paging.size(size);
        int pageIndex = Paging.page(page);
        return PageResponse.of(customerQuery.search(criteria, pageIndex * pageSize, pageSize), pageIndex, pageSize,
                customerQuery.count(criteria));
    }

    @Transactional(readOnly = true)
    public CustomerDetail detail(AuthenticatedUser user, Long customerId) {
        staffAccessService.memberOf(user);
        CustomerProfile profile = find(customerId);
        CustomerSummary summary = summaryOf(profile.getCustomerId());
        List<CustomerAddressView> addresses = addressRepository.findActive(customerId)
                .stream().map(address -> new CustomerAddressView(address.getAddressId(), address.getRecipientName(),
                        address.getPhone(), address.fullAddress(), Boolean.TRUE.equals(address.getIsDefault())))
                .toList();
        List<CustomerVoucherView> vouchers = voucherService.getMyVouchers(customerId.intValue(), "available").stream()
                .map(voucher -> new CustomerVoucherView(voucher.customerVoucherId(), voucher.code(), voucher.title(),
                        voucher.summary(), voucher.source(), voucher.sharedWithCouple(), voucher.expiresAt()))
                .toList();
        return new CustomerDetail(summary, addresses, vouchers, coupleOf(customerId.intValue()),
                customerQuery.usualSizes(customerId));
    }

    /** Invoices of the customer (online orders and counter invoices), newest first. */
    @Transactional(readOnly = true)
    public PageResponse<CustomerInvoice> invoices(AuthenticatedUser user, Long customerId, int page, int size) {
        staffAccessService.memberOf(user);
        find(customerId);
        int pageSize = Paging.size(size);
        int pageIndex = Paging.page(page);
        return PageResponse.of(customerQuery.invoices(customerId, pageIndex * pageSize, pageSize), pageIndex,
                pageSize, customerQuery.countInvoices(customerId));
    }

    /** A customer without an account (met at the counter, or added by the admin). */
    public CustomerSummary create(AuthenticatedUser user, CreateRequest request) {
        staffAccessService.memberOf(user);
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
        return summaryOf(profile.getCustomerId());
    }

    public CustomerSummary update(AuthenticatedUser user, Long customerId, UpdateRequest request) {
        StaffMember member = staffAccessService.memberOf(user);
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
        return summaryOf(customerId);
    }

    /**
     * Admin: lock or unlock; the customer's account (if any) follows, a locked account cannot sign in. The customer
     * profile of an admin account is refused: locking it here would lock the admin out of the whole system.
     */
    public CustomerSummary setStatus(Long customerId, String status) {
        CustomerProfile profile = find(customerId);
        if (profile.getAccountId() != null && accountRepository.findById(profile.getAccountId())
                .map(account -> Roles.ADMIN.equals(account.getRole())).orElse(false)) {
            throw new ConflictException("Đây là hồ sơ mua hàng của tài khoản quản trị, không khoá ở trang khách hàng");
        }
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
        return summaryOf(customerId);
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
        boolean together = "active".equals(couple.getStatus()) && couple.getPairedAt() != null;
        Long loveDays = together ? loveDayCalculator.loveDays(couple.getPairedAt()) : null;
        // the next Love Milestone not reached yet (100 days, 1 year...): what the staff can congratulate on
        Milestone next = loveDays == null ? null : milestoneRepository.findByIsActiveTrueOrderByRequiredDaysAsc().stream()
                .filter(milestone -> milestone.getRequiredDays() != null && milestone.getRequiredDays() > loveDays)
                .findFirst().orElse(null);
        String nextName = next == null ? null : next.getMilestoneName();
        Integer nextDays = next == null ? null : next.getRequiredDays();
        if (loveDays != null) {
            // a whole year together ("Tròn 3 năm yêu") when it comes before the next milestone, or after the last one
            LocalDate pairedOn = couple.getPairedAt().toLocalDate();
            LocalDate today = loveDayCalculator.now().toLocalDate();
            int years = Period.between(pairedOn, today).getYears() + 1;
            int yearDay = (int) ChronoUnit.DAYS.between(pairedOn, pairedOn.plusYears(years));
            if (nextDays == null || yearDay < nextDays) {
                nextName = "Tròn " + years + " năm yêu";
                nextDays = yearDay;
            }
        }
        return new CustomerCoupleView(couple.getCoupleId(), couple.getCoupleName(), couple.getStatus(),
                partner == null ? null : partner.getCustomerId(),
                partner == null ? couple.getInvitedPhone() : partner.getFullName(),
                partner == null ? null : partner.getCustomerCode(), couple.getSharedPoints(), couple.getPairedAt(),
                couple.getAnniversaryDate(), loveDays, nextName, nextDays, nextDays == null ? null : nextDays - loveDays,
                together && partner != null ? customerQuery.usualSizes(partner.getCustomerId()) : List.of());
    }

    private CustomerSummary summaryOf(Long customerId) {
        return customerQuery.findOne(customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy khách hàng #" + customerId));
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
