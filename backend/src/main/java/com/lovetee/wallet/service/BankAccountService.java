package com.lovetee.wallet.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.FieldErrorResponse;
import com.lovetee.common.util.Masking;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.myaccount.service.PasswordConfirmation;
import com.lovetee.wallet.bank.BankAccountVerifier;
import com.lovetee.wallet.bank.BankCatalog;
import com.lovetee.wallet.bank.HolderNames;
import com.lovetee.wallet.config.DemoMode;
import com.lovetee.wallet.dto.WalletDtos.AdminBankAccountView;
import com.lovetee.wallet.dto.WalletDtos.BankAccountRequest;
import com.lovetee.wallet.dto.WalletDtos.BankAccountView;
import com.lovetee.wallet.entity.CustomerBankAccount;
import com.lovetee.wallet.repository.CustomerBankAccountRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;

/**
 * Bank accounts linked by a customer: at most 5, exactly one default, holder = the customer (same name as the profile
 * without marks, stored IN HOA KHÔNG DẤU), one bank + number once. Linking and removing ask for the password again.
 * Only verified accounts receive withdrawals. The customer only ever sees ****6789; the admin sees the full number.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class BankAccountService {

    private final CustomerBankAccountRepository repository;
    private final CustomerProfileRepository customerProfileRepository;
    private final PasswordConfirmation passwordConfirmation;
    private final BankCatalog bankCatalog;
    private final BankAccountVerifier verifier;
    private final DemoMode demoMode;
    private final Clock clock;

    @Transactional(readOnly = true)
    public List<BankAccountView> list(Long customerId) {
        return repository.findActive(customerId).stream().map(this::view).toList();
    }

    public BankAccountView add(Integer accountId, Long customerId, BankAccountRequest request) {
        passwordConfirmation.verify(accountId, request.getCurrentPassword());
        CustomerProfile profile = customerProfileRepository.findForUpdate(customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy hồ sơ khách hàng"));
        BankCatalog.Bank bank = bankCatalog.find(request.getBankCode())
                .orElseThrow(() -> field("bankCode", "Chọn ngân hàng trong danh sách"));
        String number = request.getAccountNumber().trim();
        String holder = HolderNames.normalize(request.getAccountHolder());
        if (!HolderNames.sameName(holder, profile.getFullName())) {
            throw field("accountHolder", "Tên chủ tài khoản phải trùng họ tên trong hồ sơ ("
                    + HolderNames.normalize(profile.getFullName()) + "). Chỉ liên kết tài khoản đứng tên chính bạn.");
        }
        long count = repository.countByCustomerIdAndIsActiveTrue(customerId);
        if (count >= WalletRules.MAX_BANK_ACCOUNTS) {
            throw new ConflictException("Bạn đã liên kết đủ " + WalletRules.MAX_BANK_ACCOUNTS
                    + " tài khoản. Hãy gỡ bớt một tài khoản trước khi thêm.");
        }
        if (repository.existsByCustomerIdAndBankCodeAndAccountNumberAndIsActiveTrue(customerId, bank.code(), number)) {
            throw new ConflictException("Tài khoản " + bank.shortName() + " " + Masking.accountNumber(number) + " đã được liên kết");
        }
        LocalDateTime now = now();
        CustomerBankAccount saved = repository.saveAndFlush(CustomerBankAccount.builder()
                .customerId(customerId)
                .bankCode(bank.code())
                .bankName(bank.shortName())
                .accountNumber(number)
                .accountHolder(holder)
                .isDefault(count == 0)
                .status(CustomerBankAccount.PENDING_VERIFICATION)
                .isActive(true)
                .createdAt(now)
                .updatedAt(now)
                .build());
        verifier.requestVerification(saved);
        log.info("Customer {} linked bank account #{} ({})", customerId, saved.getBankAccountId(), bank.code());
        return view(saved);
    }

    public BankAccountView setDefault(Long customerId, Integer bankAccountId) {
        customerProfileRepository.findForUpdate(customerId);
        CustomerBankAccount target = own(customerId, bankAccountId);
        makeDefault(customerId, target);
        return view(target);
    }

    /** Soft delete (is_active = 0); the next account becomes the default. Withdrawals keep their own snapshot. */
    public void remove(Integer accountId, Long customerId, Integer bankAccountId, String password) {
        passwordConfirmation.verify(accountId, password);
        customerProfileRepository.findForUpdate(customerId);
        CustomerBankAccount account = own(customerId, bankAccountId);
        boolean wasDefault = Boolean.TRUE.equals(account.getIsDefault());
        account.setIsActive(false);
        account.setIsDefault(false);
        account.setUpdatedAt(now());
        repository.saveAndFlush(account);
        if (wasDefault) {
            repository.findActive(customerId).stream().findFirst().ifPresent(next -> makeDefault(customerId, next));
        }
        log.info("Customer {} removed bank account #{}", customerId, bankAccountId);
    }

    /** Demo button "Giả lập xác minh thành công / thất bại" (never in prod). */
    public BankAccountView simulateVerification(Long customerId, Integer bankAccountId, String status) {
        if (!demoMode.bankVerificationSimulationAllowed()) {
            throw new ResourceNotFoundException("Không có chức năng giả lập xác minh");
        }
        return view(decide(own(customerId, bankAccountId), status));
    }

    // ---------------------------------------------------------------- admin

    @Transactional(readOnly = true)
    public List<AdminBankAccountView> listForAdmin(Long customerId) {
        return repository.findActive(customerId).stream().map(BankAccountService::adminView).toList();
    }

    /** The admin verifies by hand (e.g. after checking the holder name with the bank). */
    public AdminBankAccountView decideByAdmin(Long customerId, Integer bankAccountId, String status) {
        return adminView(decide(own(customerId, bankAccountId), status));
    }

    /** A verified active account of the customer (withdrawals, refunds by transfer). */
    @Transactional(readOnly = true)
    public CustomerBankAccount verifiedAccount(Long customerId, Integer bankAccountId) {
        CustomerBankAccount account = own(customerId, bankAccountId);
        if (!account.isVerified()) {
            throw new ConflictException("Tài khoản " + account.getBankName() + " " + Masking.accountNumber(account.getAccountNumber())
                    + " chưa được xác minh, chưa nhận tiền được");
        }
        return account;
    }

    // ---------------------------------------------------------------- helpers

    private CustomerBankAccount decide(CustomerBankAccount account, String status) {
        if (!CustomerBankAccount.VERIFIED.equals(status) && !CustomerBankAccount.REJECTED.equals(status)) {
            throw field("status", "Trạng thái là verified hoặc rejected");
        }
        account.setStatus(status);
        account.setVerifiedAt(CustomerBankAccount.VERIFIED.equals(status) ? now() : null);
        account.setUpdatedAt(now());
        return repository.save(account);
    }

    /** The old default is cleared first: the unique index allows one default per customer. */
    private void makeDefault(Long customerId, CustomerBankAccount target) {
        for (CustomerBankAccount other : repository.findActive(customerId)) {
            if (Boolean.TRUE.equals(other.getIsDefault()) && !other.getBankAccountId().equals(target.getBankAccountId())) {
                other.setIsDefault(false);
                other.setUpdatedAt(now());
                repository.saveAndFlush(other);
            }
        }
        target.setIsDefault(true);
        target.setUpdatedAt(now());
        repository.saveAndFlush(target);
    }

    private CustomerBankAccount own(Long customerId, Integer bankAccountId) {
        return repository.findOwnActive(customerId, bankAccountId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài khoản ngân hàng #" + bankAccountId));
    }

    private BankAccountView view(CustomerBankAccount account) {
        return new BankAccountView(account.getBankAccountId(), account.getBankCode(), account.getBankName(),
                Masking.accountNumber(account.getAccountNumber()), account.getAccountHolder(),
                Boolean.TRUE.equals(account.getIsDefault()), account.getStatus(), WalletLabels.bankAccount(account.getStatus()),
                account.getVerifiedAt(), account.getCreatedAt(),
                !account.isVerified() && demoMode.bankVerificationSimulationAllowed());
    }

    static AdminBankAccountView adminView(CustomerBankAccount account) {
        return new AdminBankAccountView(account.getBankAccountId(), account.getBankCode(), account.getBankName(),
                account.getAccountNumber(), account.getAccountHolder(), Boolean.TRUE.equals(account.getIsDefault()),
                account.getStatus(), WalletLabels.bankAccount(account.getStatus()), account.getVerifiedAt(),
                account.getCreatedAt());
    }

    private static BadRequestException field(String name, String message) {
        return new BadRequestException(message, List.of(new FieldErrorResponse(name, message)));
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
    }
}
