package com.lovetee.myaccount.service;

import com.lovetee.common.exception.ForbiddenException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.exception.TooManyRequestsException;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.myaccount.entity.LoveIdChange;
import com.lovetee.myaccount.repository.LoveIdChangeRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;

/**
 * ID LoveTee of the online customers (the partner types it to invite them). Given when the customer profile of an
 * account is created, and at startup to any online customer still without one. Changing it needs the password and is
 * limited to MAX_CHANGES_PER_DAY; the old ID stops working at once (invitations already sent stay valid: they hold the
 * customer id, not the ID LoveTee). Walk-in customers without an account have none.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Order(20) // after AdminProfileService (admins' customer profiles)
public class LoveIdService implements ApplicationRunner {

    public static final int MAX_CHANGES_PER_DAY = 3;
    private static final int MAX_ATTEMPTS = 20;

    private final CustomerProfileRepository customerProfileRepository;
    private final LoveIdChangeRepository changeRepository;
    private final PasswordConfirmation passwordConfirmation;
    private final Clock clock;

    /** Startup: every online customer gets an ID LoveTee (customers created before migration 007 or by data.sql). */
    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        int assigned = 0;
        for (CustomerProfile profile : customerProfileRepository.findOnlineWithoutLoveId()) {
            assignIfMissing(profile);
            assigned++;
        }
        if (assigned > 0) {
            log.info("ID LoveTee given to {} online customers", assigned);
        }
    }

    /** Gives an ID LoveTee to an online customer that has none (no-op for walk-in customers). */
    @Transactional
    public CustomerProfile assignIfMissing(CustomerProfile profile) {
        if (profile.getAccountId() == null || profile.getLoveId() != null) {
            return profile;
        }
        profile.setLoveId(freshId());
        return customerProfileRepository.save(profile);
    }

    /** Changes for the rest of today (0 = no more change today). */
    @Transactional(readOnly = true)
    public int changesLeftToday(Long customerId) {
        long done = changeRepository.countByCustomerIdAndChangedAtGreaterThanEqual(customerId, startOfToday());
        return (int) Math.max(0, MAX_CHANGES_PER_DAY - done);
    }

    /** New ID LoveTee for the signed-in customer, after the password typed again; the old one is invalid at once. */
    @Transactional
    public String regenerate(Integer accountId, Long customerId, String password) {
        passwordConfirmation.verify(accountId, password);
        CustomerProfile profile = customerProfileRepository.findForUpdate(customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy hồ sơ khách hàng"));
        if (profile.getAccountId() == null) {
            throw new ForbiddenException("Khách tại quầy không có ID LoveTee");
        }
        if (changesLeftToday(customerId) == 0) {
            throw new TooManyRequestsException("Bạn đã đổi ID LoveTee " + MAX_CHANGES_PER_DAY
                    + " lần hôm nay. Vui lòng thử lại vào ngày mai.");
        }
        String oldId = profile.getLoveId();
        String newId = freshId();
        profile.setLoveId(newId);
        customerProfileRepository.save(profile);
        changeRepository.save(LoveIdChange.builder().customerId(customerId).oldLoveId(oldId).newLoveId(newId)
                .changedAt(LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS)).build());
        log.info("Customer {} changed the ID LoveTee", customerId);
        return newId;
    }

    /** A random ID not used by anybody (UX_customer_profiles_love_id is the last guard). */
    private String freshId() {
        for (int attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
            String candidate = LoveIdGenerator.next();
            if (!customerProfileRepository.existsByLoveId(candidate)) {
                return candidate;
            }
        }
        throw new IllegalStateException("Could not find a free ID LoveTee");
    }

    private LocalDateTime startOfToday() {
        return LocalDate.now(clock).atStartOfDay();
    }
}
