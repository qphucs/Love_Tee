package com.lovetee.account.service;

import com.lovetee.account.Account;
import com.lovetee.account.AccountRepository;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.myaccount.service.LoveIdService;
import com.lovetee.security.Roles;
import com.lovetee.staff.StaffProfile;
import com.lovetee.staff.StaffProfileRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * The admin uses every area of the shop: administration, the counter (a staff profile: shifts and invoices carry a
 * seller) and shopping (a customer profile: cart, orders, vouchers, couple). Both profiles are created for every active
 * admin at startup and, for an admin created later, on their first request.
 * <p>
 * Creation runs in its own transaction. account_id is UNIQUE in both tables, so when two first requests race one
 * insert fails; the loser then reads the rows the winner created.
 */
@Slf4j
@Service
public class AdminProfileService implements ApplicationRunner {

    static final String POSITION = "Quản trị viên";

    private final AccountRepository accountRepository;
    private final CustomerProfileRepository customerProfileRepository;
    private final StaffProfileRepository staffProfileRepository;
    private final TransactionTemplate newTransaction;
    private final LoveIdService loveIdService;

    public AdminProfileService(AccountRepository accountRepository, CustomerProfileRepository customerProfileRepository,
                               StaffProfileRepository staffProfileRepository, PlatformTransactionManager transactionManager,
                               LoveIdService loveIdService) {
        this.loveIdService = loveIdService;
        this.accountRepository = accountRepository;
        this.customerProfileRepository = customerProfileRepository;
        this.staffProfileRepository = staffProfileRepository;
        this.newTransaction = new TransactionTemplate(transactionManager);
        this.newTransaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    /** Startup: every active admin gets the missing profiles. A failure is logged; the first request tries again. */
    @Override
    public void run(ApplicationArguments args) {
        for (Account admin : accountRepository.findByRoleInAndStatus(List.of(Roles.ADMIN), "active")) {
            try {
                ensureProfiles(admin);
            } catch (RuntimeException e) {
                log.warn("Could not create the profiles of admin account {}: {}", admin.getAccountId(), e.getMessage());
            }
        }
    }

    /** Customer profile id of an admin account, creating the profiles when missing. */
    public Long customerIdOf(Account admin) {
        return customerProfileRepository.findByAccountId(admin.getAccountId())
                .map(CustomerProfile::getCustomerId)
                .orElseGet(() -> ensureProfiles(admin));
    }

    /** Creates what is missing (customer and staff profile) and returns the customer profile id. */
    public Long ensureProfiles(Account admin) {
        if (!Roles.ADMIN.equals(admin.getRole())) {
            throw new IllegalArgumentException("Account " + admin.getAccountId() + " is not an admin");
        }
        try {
            return newTransaction.execute(status -> create(admin));
        } catch (DataIntegrityViolationException e) {
            // Another request created a profile at the same moment (UNIQUE account_id): use what it created.
            log.info("Profiles of admin account {} were created concurrently, reading them again", admin.getAccountId());
            return newTransaction.execute(status -> create(admin));
        }
    }

    private Long create(Account admin) {
        Optional<StaffProfile> existingStaff = staffProfileRepository.findByAccount_AccountId(admin.getAccountId());
        CustomerProfile customer = customerProfileRepository.findByAccountId(admin.getAccountId()).orElse(null);
        String name = existingStaff.map(StaffProfile::getFullName)
                .or(() -> Optional.ofNullable(customer).map(CustomerProfile::getFullName))
                .orElseGet(() -> nameFromEmail(admin.getEmail()));
        String phone = existingStaff.map(StaffProfile::getPhone).orElse(null);

        if (existingStaff.isEmpty()) {
            StaffProfile staff = staffProfileRepository.saveAndFlush(StaffProfile.builder()
                    .account(accountRepository.getReferenceById(admin.getAccountId()))
                    // staff_code is NOT NULL UNIQUE: a placeholder until the id is known
                    .staffCode("TMP" + UUID.randomUUID().toString().replace("-", "").substring(0, 20))
                    .fullName(name)
                    .positionName(POSITION)
                    .isActive(true)
                    .build());
            staff.setStaffCode(staffProfileRepository.codeFor(staff.getStaffId()));
            staffProfileRepository.saveAndFlush(staff);
            log.info("Created staff profile {} for admin account {}", staff.getStaffCode(), admin.getAccountId());
        }
        if (customer != null) {
            return customer.getCustomerId();
        }
        // phone and email are UNIQUE among customers: left empty when a walk-in customer already uses them
        String email = admin.getEmail() != null && !customerProfileRepository.existsByEmail(admin.getEmail())
                ? admin.getEmail() : null;
        String customerPhone = phone != null && !customerProfileRepository.existsByPhone(phone) ? phone : null;
        CustomerProfile created = customerProfileRepository.saveAndFlush(CustomerProfile.builder()
                .accountId(admin.getAccountId())
                .customerCode("TMP-" + UUID.randomUUID())
                .fullName(name)
                .phone(customerPhone)
                .email(email)
                .build());
        created.setCustomerCode(String.format("CUS%06d", created.getCustomerId()));
        customerProfileRepository.saveAndFlush(created);
        loveIdService.assignIfMissing(created);
        log.info("Created customer profile {} for admin account {}", created.getCustomerCode(), admin.getAccountId());
        return created.getCustomerId();
    }

    /** full_name holds 100 characters; before any profile the email is the only name an admin account has. */
    private static String nameFromEmail(String email) {
        String name = email == null || email.isBlank() ? POSITION : email.trim();
        return name.length() > 100 ? name.substring(0, 100) : name;
    }
}
