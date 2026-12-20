package com.lovetee.myaccount.service;

import com.lovetee.account.Account;
import com.lovetee.account.AccountRepository;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.FieldErrorResponse;
import com.lovetee.common.storage.StorageService;
import com.lovetee.common.util.Masking;
import com.lovetee.common.storage.ImageFileInspector;
import com.lovetee.common.storage.ImageFileInspector.InspectedImage;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.myaccount.dto.ProfileDtos.MyProfileView;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;
import java.util.Locale;

/**
 * Profile of the signed-in customer: the view (email and phone masked), the profile picture, and the changes of email
 * and phone, which ask for the current password again. The new email is also the sign-in email (accounts.email) and
 * both change in one transaction. Name, gender and date of birth: PUT /me/profile (AccountService).
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class MyProfileService {

    static final long AVATAR_MAX_BYTES = 2L * 1024 * 1024;
    static final int AVATAR_MIN_PX = 200;
    static final String AVATAR_FOLDER = "avatars";

    private final CustomerProfileRepository customerProfileRepository;
    private final AccountRepository accountRepository;
    private final PasswordConfirmation passwordConfirmation;
    private final LoveIdService loveIdService;
    private final StorageService storageService;

    @Transactional(readOnly = true)
    public MyProfileView profile(Long customerId) {
        return toView(find(customerId));
    }

    /** JPG / PNG / WEBP checked from the content, at most 2MB, at least 200x200; the new picture replaces the old one. */
    public MyProfileView changeAvatar(Long customerId, MultipartFile file) throws IOException {
        if (file == null || file.isEmpty()) {
            throw new BadRequestException("Vui lòng chọn ảnh đại diện");
        }
        InspectedImage image;
        try {
            image = ImageFileInspector.inspectDesignImage(file.getOriginalFilename(), file.getContentType(), file.getBytes(),
                    AVATAR_MAX_BYTES, AVATAR_MIN_PX);
        } catch (ImageFileInspector.InvalidImageException e) {
            throw new BadRequestException(e.getMessage(), List.of(new FieldErrorResponse("file", e.getMessage())));
        }
        CustomerProfile profile = find(customerId);
        String oldUrl = profile.getAvatarUrl();
        profile.setAvatarUrl(storageService.store(image.content(), AVATAR_FOLDER, image.format().getExtension()));
        customerProfileRepository.save(profile);
        if (oldUrl != null) {
            storageService.delete(oldUrl);
        }
        return toView(profile);
    }

    public MyProfileView removeAvatar(Long customerId) {
        CustomerProfile profile = find(customerId);
        String oldUrl = profile.getAvatarUrl();
        if (oldUrl != null) {
            profile.setAvatarUrl(null);
            customerProfileRepository.save(profile);
            storageService.delete(oldUrl);
        }
        return toView(profile);
    }

    /** New email (also the sign-in email), after the password; unique among accounts and customers. */
    public MyProfileView changeEmail(Integer accountId, Long customerId, String newEmail, String password) {
        Account account = passwordConfirmation.verify(accountId, password);
        CustomerProfile profile = find(customerId);
        String email = newEmail.trim().toLowerCase(Locale.ROOT);
        if (email.equalsIgnoreCase(account.getEmail())) {
            throw fieldError("email", "Email mới trùng với email hiện tại");
        }
        if (accountRepository.existsByEmailAndAccountIdNot(email, accountId)
                || customerProfileRepository.existsByEmailAndCustomerIdNot(email, customerId)) {
            throw new ConflictException("Email này đã được tài khoản khác sử dụng");
        }
        account.setEmail(email);
        accountRepository.save(account);
        profile.setEmail(email);
        customerProfileRepository.save(profile);
        log.info("Customer {} changed the email", customerId);
        return toView(profile);
    }

    /** New mobile number, after the password; unique among customers. */
    public MyProfileView changePhone(Integer accountId, Long customerId, String newPhone, String password) {
        passwordConfirmation.verify(accountId, password);
        CustomerProfile profile = find(customerId);
        String phone = newPhone.trim();
        if (phone.equals(profile.getPhone())) {
            throw fieldError("phone", "Số điện thoại mới trùng với số hiện tại");
        }
        if (customerProfileRepository.existsByPhoneAndCustomerIdNot(phone, customerId)) {
            throw new ConflictException("Số điện thoại này đã được khách hàng khác sử dụng");
        }
        profile.setPhone(phone);
        customerProfileRepository.save(profile);
        log.info("Customer {} changed the phone number", customerId);
        return toView(profile);
    }

    /**
     * An order was placed with this receiver phone: an account without a phone yet (signed up with Google) keeps it,
     * so the "add your phone" notice goes away. Skipped when the account has a phone already or another customer
     * uses that number (the profile's phone stays unique). No password asked: nothing is replaced, the customer
     * just typed the number. Returns whether the phone was filled.
     */
    public boolean fillPhoneIfMissing(Long customerId, String phone) {
        if (customerId == null || phone == null || !phone.trim().matches("^0\\d{9}$")) {
            return false;
        }
        CustomerProfile profile = customerProfileRepository.findById(customerId).orElse(null);
        String number = phone.trim();
        if (profile == null || (profile.getPhone() != null && !profile.getPhone().isBlank())
                || customerProfileRepository.existsByPhoneAndCustomerIdNot(number, customerId)) {
            return false;
        }
        profile.setPhone(number);
        customerProfileRepository.save(profile);
        log.info("Customer {} had no phone: filled from the order receiver phone", customerId);
        return true;
    }

    private MyProfileView toView(CustomerProfile profile) {
        return new MyProfileView(profile.getCustomerId(), profile.getCustomerCode(), profile.getFullName(),
                Masking.email(profile.getEmail()), Masking.phone(profile.getPhone()), profile.getPhone() != null,
                profile.getGender(), profile.getDob(), profile.getAvatarUrl(), profile.getLoveId(),
                profile.getLoveId() == null ? 0 : loveIdService.changesLeftToday(profile.getCustomerId()),
                profile.getTotalPoints() == null ? 0 : profile.getTotalPoints(), profile.getCreatedAt());
    }

    private CustomerProfile find(Long customerId) {
        return customerProfileRepository.findById(customerId)
                .filter(profile -> profile.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy hồ sơ khách hàng"));
    }

    private static BadRequestException fieldError(String field, String message) {
        return new BadRequestException(message, List.of(new FieldErrorResponse(field, message)));
    }
}
