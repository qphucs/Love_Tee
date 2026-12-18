package com.lovetee.account.service;

import com.lovetee.account.Account;
import com.lovetee.account.AccountRepository;
import com.lovetee.account.dto.ChangePasswordRequest;
import com.lovetee.account.dto.CurrentUserResponse;
import com.lovetee.account.dto.UpdateProfileRequest;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.response.FieldErrorResponse;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.myaccount.service.LoveIdService;
import com.lovetee.security.Roles;
import com.lovetee.staff.StaffProfile;
import com.lovetee.staff.StaffProfileRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.Period;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Transactional
public class AccountService {

    private final AccountRepository accountRepository;
    private final CustomerProfileRepository customerProfileRepository;
    private final StaffProfileRepository staffProfileRepository;
    private final PasswordEncoder passwordEncoder;
    private final LoveIdService loveIdService;
    private final Clock clock;

    static final int MIN_AGE = 13;
    static final int MAX_AGE = 100;

    @Transactional(readOnly = true)
    public CurrentUserResponse getCurrentUser(Integer accountId) {
        return toCurrentUser(findAccount(accountId));
    }

    public CurrentUserResponse updateProfile(Integer accountId, UpdateProfileRequest request) {
        Account account = findAccount(accountId);
        String phone = blankToNull(request.getPhone());
        checkAge(request.getDob());

        // The customer profile (customers, and the admin who also shops): name, gender, date of birth. Its phone and
        // email change only through PUT /me/phone and /me/email, which ask for the password again.
        if (!Roles.STAFF.equals(account.getRole())) {
            CustomerProfile profile = ensureCustomerProfile(account);
            profile.setFullName(request.getFullName().trim().replaceAll("\\s+", " "));
            profile.setGender(blankToNull(request.getGender()));
            profile.setDob(request.getDob());
            customerProfileRepository.save(profile);
        }
        if (!Roles.CUSTOMER.equals(account.getRole())) {
            StaffProfile staff = staffProfileRepository.findByAccount_AccountId(accountId)
                    .orElseThrow(() -> new BadRequestException("Tài khoản quản trị này chưa có hồ sơ nhân viên"));
            if (phone != null && staffProfileRepository.existsByPhoneAndStaffIdNot(phone, staff.getStaffId())) {
                throw new BadRequestException("Số điện thoại đã được sử dụng");
            }
            staff.setFullName(request.getFullName().trim());
            if (request.getPhone() != null) { // absent = unchanged (the shop profile form of an admin does not send it)
                staff.setPhone(phone);
            }
            staffProfileRepository.save(staff);
        }
        return toCurrentUser(account);
    }

    public void changePassword(Integer accountId, ChangePasswordRequest request) {
        Account account = findAccount(accountId);
        // an account created with Google sets its first password without an old one
        if (account.isHasPassword()) {
            String old = request.getOldPassword();
            if (old == null || old.isBlank()) {
                throw new BadRequestException("Vui lòng nhập mật khẩu hiện tại");
            }
            if (!passwordEncoder.matches(old, account.getPasswordHash())) {
                throw new BadRequestException("Mật khẩu hiện tại không đúng");
            }
            if (old.equals(request.getNewPassword())) {
                throw new BadRequestException("Mật khẩu mới phải khác mật khẩu hiện tại");
            }
        }
        account.setPasswordHash(passwordEncoder.encode(request.getNewPassword()));
        account.setHasPassword(true);
        // every token issued before now is refused: the other devices have to sign in again
        account.setPasswordChangedAt(LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS));
        accountRepository.save(account);
    }

    /** Date of birth: not in the future, age from MIN_AGE to MAX_AGE. */
    void checkAge(LocalDate dob) {
        if (dob == null) {
            return;
        }
        LocalDate today = LocalDate.now(clock);
        if (dob.isAfter(today)) {
            throw new BadRequestException("Ngày sinh không được ở tương lai",
                    List.of(new FieldErrorResponse("dob", "Ngày sinh không được ở tương lai")));
        }
        int age = Period.between(dob, today).getYears();
        if (age < MIN_AGE || age > MAX_AGE) {
            String message = "Tuổi phải từ " + MIN_AGE + " đến " + MAX_AGE;
            throw new BadRequestException(message, List.of(new FieldErrorResponse("dob", message)));
        }
    }

    /**
     * Customer accounts must have a customer_profiles row for cart/checkout to work.
     * Older seed accounts may miss it, so it is created on demand with the email as the display name.
     */
    public CustomerProfile ensureCustomerProfile(Account account) {
        return customerProfileRepository.findByAccountId(account.getAccountId())
                .orElseGet(() -> createCustomerProfile(account, account.getEmail(), null, null, null));
    }

    public CustomerProfile createCustomerProfile(Account account, String fullName, String phone,
                                                 String gender, LocalDate dob) {
        // customer_code is NOT NULL UNIQUE: save with a temporary unique code, then derive the final code from the id.
        CustomerProfile profile = CustomerProfile.builder()
                .accountId(account.getAccountId())
                .customerCode("TMP-" + UUID.randomUUID())
                .fullName(fullName)
                .phone(phone)
                .email(account.getEmail())
                .gender(gender)
                .dob(dob)
                .build();
        profile = customerProfileRepository.saveAndFlush(profile);
        profile.setCustomerCode(String.format("CUS%06d", profile.getCustomerId()));
        // online customer: an ID LoveTee to be invited as a couple
        return loveIdService.assignIfMissing(customerProfileRepository.save(profile));
    }

    public CurrentUserResponse toCurrentUser(Account account) {
        CurrentUserResponse.CurrentUserResponseBuilder builder = CurrentUserResponse.builder()
                .accountId(account.getAccountId())
                .email(account.getEmail())
                .role(account.getRole())
                .status(account.getStatus())
                .hasPassword(account.isHasPassword())
                .fullName(account.getEmail());

        if (!Roles.STAFF.equals(account.getRole())) {
            customerProfileRepository.findByAccountId(account.getAccountId()).ifPresent(profile -> builder
                    .customerId(profile.getCustomerId())
                    .customerCode(profile.getCustomerCode())
                    .fullName(profile.getFullName())
                    .phone(profile.getPhone())
                    .gender(profile.getGender())
                    .dob(profile.getDob())
                    .totalPoints(profile.getTotalPoints())
                    .avatarUrl(profile.getAvatarUrl())
                    .loveId(profile.getLoveId()));
        }
        if (!Roles.CUSTOMER.equals(account.getRole())) {
            // admin: the staff profile name wins (it is the name shown in the back office)
            Optional<StaffProfile> staff = staffProfileRepository.findByAccount_AccountId(account.getAccountId());
            staff.ifPresent(profile -> builder
                    .staffId(profile.getStaffId())
                    .staffCode(profile.getStaffCode())
                    .fullName(profile.getFullName())
                    .phone(profile.getPhone())
                    .positionName(profile.getPositionName()));
        }
        return builder.build();
    }

    private Account findAccount(Integer accountId) {
        return accountRepository.findById(accountId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài khoản"));
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
