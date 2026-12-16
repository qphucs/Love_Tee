package com.lovetee.wallet.service;

import com.lovetee.account.service.AccountDirectory;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.exception.TooManyRequestsException;
import com.lovetee.common.response.FieldErrorResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.search.DateRanges;
import com.lovetee.common.util.Masking;
import com.lovetee.common.util.MoneyFormat;
import com.lovetee.common.util.Paging;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.myaccount.service.PasswordConfirmation;
import com.lovetee.notification.entity.NotificationRefType;
import com.lovetee.notification.entity.NotificationType;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.wallet.dto.WalletDtos.AdminWithdrawalView;
import com.lovetee.wallet.dto.WalletDtos.WithdrawalRequest;
import com.lovetee.wallet.dto.WalletDtos.WithdrawalView;
import com.lovetee.wallet.entity.CustomerBankAccount;
import com.lovetee.wallet.entity.WalletTransactionType;
import com.lovetee.wallet.entity.WalletWithdrawal;
import com.lovetee.wallet.repository.WalletWithdrawalRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Withdrawal from Ví LoveTee to the customer's own verified bank account. The wallet is debited when the request is
 * made (the money cannot be spent twice); the admin approves, transfers by hand from the shop's account and completes
 * with the bank's transfer reference, or rejects with a reason (the money goes back to the wallet). The customer may
 * cancel while it is still pending. Every step is recorded (who, when) and notified.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class WithdrawalService {

    private final WalletWithdrawalRepository repository;
    private final BankReferenceGuard referenceGuard;
    private final WalletService walletService;
    private final BankAccountService bankAccountService;
    private final PasswordConfirmation passwordConfirmation;
    private final CustomerProfileRepository customerProfileRepository;
    private final NotificationService notificationService;
    private final AccountDirectory accountDirectory;
    private final Clock clock;

    // ---------------------------------------------------------------- customer

    public WithdrawalView create(Integer accountId, Long customerId, WithdrawalRequest request) {
        passwordConfirmation.verify(accountId, request.getCurrentPassword());
        BigDecimal amount = request.getAmount();
        if (amount == null || amount.compareTo(WalletRules.WITHDRAW_MIN) < 0) {
            throw amountError("Số tiền rút tối thiểu " + MoneyFormat.vnd(WalletRules.WITHDRAW_MIN));
        }
        if (amount.stripTrailingZeros().scale() > 0 || !WalletRules.isMultipleOfStep(amount)) {
            throw amountError("Số tiền rút là bội số của 1.000 ₫");
        }
        CustomerBankAccount bank = bankAccountService.verifiedAccount(customerId, request.getBankAccountId());

        BigDecimal balance = walletService.lock(customerId); // the limits below are checked under the wallet lock
        if (amount.compareTo(balance) > 0) {
            throw amountError("Số tiền rút lớn hơn số dư ví (" + MoneyFormat.vnd(balance) + ")");
        }
        LocalDateTime now = now();
        LocalDateTime dayStart = LocalDate.now(clock).atStartOfDay();
        LocalDateTime dayEnd = dayStart.plusDays(1);
        if (repository.countCounted(customerId, dayStart, dayEnd) >= WalletRules.WITHDRAW_DAILY_COUNT) {
            throw new TooManyRequestsException("Mỗi ngày rút tối đa " + WalletRules.WITHDRAW_DAILY_COUNT
                    + " lần. Vui lòng thử lại vào ngày mai.");
        }
        BigDecimal today = repository.sumCounted(customerId, dayStart, dayEnd);
        if (today.add(amount).compareTo(WalletRules.WITHDRAW_DAILY_AMOUNT) > 0) {
            throw amountError("Mỗi ngày rút tối đa " + MoneyFormat.vnd(WalletRules.WITHDRAW_DAILY_AMOUNT)
                    + "; hôm nay bạn còn rút được " + MoneyFormat.vnd(WalletRules.WITHDRAW_DAILY_AMOUNT.subtract(today).max(BigDecimal.ZERO)));
        }

        WalletWithdrawal withdrawal = repository.saveAndFlush(WalletWithdrawal.builder()
                .customerId(customerId)
                .bankAccountId(bank.getBankAccountId())
                .bankCode(bank.getBankCode())
                .bankName(bank.getBankName())
                .accountNumber(bank.getAccountNumber())
                .accountHolder(bank.getAccountHolder())
                .amount(amount)
                .fee(WalletRules.WITHDRAW_FEE)
                .status(WalletWithdrawal.PENDING)
                .createdAt(now)
                .updatedAt(now)
                .build());
        walletService.debit(customerId, new WalletService.Entry(WalletTransactionType.WITHDRAW, amount,
                withdrawal.getWithdrawalId(), "Rút về " + bank.getBankName() + " " + Masking.accountNumber(bank.getAccountNumber())
                        + " (" + withdrawal.getWithdrawalCode() + ")", accountId));
        notificationService.notifyStaff(NotificationType.WALLET, "Yêu cầu rút tiền " + withdrawal.getWithdrawalCode(),
                MoneyFormat.vnd(amount) + " về " + bank.getBankName() + " – chờ duyệt",
                NotificationRefType.WALLET_WITHDRAWAL, withdrawal.getWithdrawalId().longValue());
        log.info("Customer {} asked withdrawal {} of {}", customerId, withdrawal.getWithdrawalCode(), amount);
        return view(withdrawal);
    }

    @Transactional(readOnly = true)
    public PageResponse<WithdrawalView> list(Long customerId, int page, int size) {
        return PageResponse.from(repository.findByCustomerId(customerId, Paging.of(page, size, newestFirst())), this::view);
    }

    /** Only while pending: the money goes back to the wallet at once. */
    public WithdrawalView cancel(Integer accountId, Long customerId, Integer withdrawalId) {
        WalletWithdrawal withdrawal = repository.findForUpdate(withdrawalId)
                .filter(found -> Objects.equals(found.getCustomerId(), customerId))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy yêu cầu rút #" + withdrawalId));
        requireStatus(withdrawal, WalletWithdrawal.PENDING);
        withdrawal.setStatus(WalletWithdrawal.CANCELLED);
        withdrawal.setUpdatedAt(now());
        repository.save(withdrawal);
        walletService.credit(customerId, new WalletService.Entry(WalletTransactionType.WITHDRAW_REVERSAL,
                withdrawal.getAmount(), withdrawalId, "Huỷ rút tiền " + withdrawal.getWithdrawalCode(), accountId));
        return view(withdrawal);
    }

    // ---------------------------------------------------------------- admin

    @Transactional(readOnly = true)
    public PageResponse<AdminWithdrawalView> search(String status, String keyword, Long customerId,
                                                    LocalDate fromDate, LocalDate toDate, int page, int size) {
        DateRanges.requireOrdered(fromDate, toDate);
        String code = keyword == null || keyword.isBlank() ? null : "%" + keyword.trim().toUpperCase(Locale.ROOT) + "%";
        Page<WalletWithdrawal> rows = repository.search(status == null || status.isBlank() ? null : status, code, customerId,
                DateRanges.startOf(fromDate), DateRanges.endExclusiveOf(toDate),
                Paging.of(page, size, newestFirst()));
        return adminPage(rows);
    }

    public AdminWithdrawalView approve(Integer adminAccountId, Integer withdrawalId) {
        WalletWithdrawal withdrawal = lock(withdrawalId);
        requireStatus(withdrawal, WalletWithdrawal.PENDING);
        mark(withdrawal, WalletWithdrawal.APPROVED, adminAccountId);
        notifyCustomer(withdrawal, "Yêu cầu rút " + withdrawal.getWithdrawalCode() + " đã được duyệt",
                "Shop đang chuyển " + MoneyFormat.vnd(withdrawal.getAmount()) + " về " + withdrawal.getBankName() + " "
                        + Masking.accountNumber(withdrawal.getAccountNumber()) + ".");
        return adminView(withdrawal);
    }

    /** The money has been transferred: transferReference = the bank's transaction code. Pending or approved. */
    public AdminWithdrawalView complete(Integer adminAccountId, Integer withdrawalId, String transferReference) {
        WalletWithdrawal withdrawal = lock(withdrawalId);
        requireStatus(withdrawal, WalletWithdrawal.PENDING, WalletWithdrawal.APPROVED);
        referenceGuard.requireUnused(transferReference);
        withdrawal.setTransferReference(transferReference.trim());
        mark(withdrawal, WalletWithdrawal.COMPLETED, adminAccountId);
        notifyCustomer(withdrawal, "Đã chuyển " + MoneyFormat.vnd(withdrawal.getAmount()) + " về tài khoản của bạn",
                "Yêu cầu rút " + withdrawal.getWithdrawalCode() + " đã hoàn tất, mã giao dịch " + withdrawal.getTransferReference() + ".");
        return adminView(withdrawal);
    }

    /** Pending or approved: the money goes back to the wallet with the reason. */
    public AdminWithdrawalView reject(Integer adminAccountId, Integer withdrawalId, String reason) {
        return reject(adminAccountId, withdrawalId, reason, false);
    }

    /** An approved request may already be on its way to the bank: confirmNotTransferred, or the money goes out twice. */
    public AdminWithdrawalView reject(Integer adminAccountId, Integer withdrawalId, String reason,
                                      boolean confirmNotTransferred) {
        WalletWithdrawal withdrawal = lock(withdrawalId);
        requireStatus(withdrawal, WalletWithdrawal.PENDING, WalletWithdrawal.APPROVED);
        if (WalletWithdrawal.APPROVED.equals(withdrawal.getStatus()) && !confirmNotTransferred) {
            throw new BadRequestException("Yêu cầu đã duyệt: xác nhận chưa chuyển khoản thì mới từ chối được");
        }
        withdrawal.setRejectReason(reason.trim());
        mark(withdrawal, WalletWithdrawal.REJECTED, adminAccountId);
        walletService.credit(withdrawal.getCustomerId(), new WalletService.Entry(WalletTransactionType.WITHDRAW_REVERSAL,
                withdrawal.getAmount(), withdrawalId, "Từ chối rút " + withdrawal.getWithdrawalCode() + ": " + reason.trim(),
                adminAccountId));
        notifyCustomer(withdrawal, "Yêu cầu rút " + withdrawal.getWithdrawalCode() + " bị từ chối",
                reason.trim() + ". " + MoneyFormat.vnd(withdrawal.getAmount()) + " đã được hoàn lại vào ví.");
        return adminView(withdrawal);
    }

    @Transactional(readOnly = true)
    public long countWaiting() {
        return repository.countByStatusIn(List.of(WalletWithdrawal.PENDING, WalletWithdrawal.APPROVED));
    }

    // ---------------------------------------------------------------- helpers

    private WalletWithdrawal lock(Integer withdrawalId) {
        return repository.findForUpdate(withdrawalId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy yêu cầu rút #" + withdrawalId));
    }

    private void mark(WalletWithdrawal withdrawal, String status, Integer adminAccountId) {
        LocalDateTime now = now();
        withdrawal.setStatus(status);
        withdrawal.setProcessedByAccountId(adminAccountId);
        withdrawal.setProcessedAt(now);
        withdrawal.setUpdatedAt(now);
        repository.save(withdrawal);
        log.info("Withdrawal {} -> {} by account {}", withdrawal.getWithdrawalCode(), status, adminAccountId);
    }

    private static void requireStatus(WalletWithdrawal withdrawal, String... allowed) {
        if (!List.of(allowed).contains(withdrawal.getStatus())) {
            throw new ConflictException("Yêu cầu rút " + withdrawal.getWithdrawalCode() + " đang ở trạng thái \""
                    + WalletLabels.withdrawal(withdrawal.getStatus()) + "\"");
        }
    }

    private void notifyCustomer(WalletWithdrawal withdrawal, String title, String content) {
        customerProfileRepository.findById(withdrawal.getCustomerId()).ifPresent(profile -> notificationService.notify(
                profile.getAccountId(), NotificationType.WALLET, title, content, NotificationRefType.WALLET_WITHDRAWAL,
                withdrawal.getWithdrawalId().longValue()));
    }

    private PageResponse<AdminWithdrawalView> adminPage(Page<WalletWithdrawal> rows) {
        Map<Long, CustomerProfile> customers = customerProfileRepository.findAllById(
                        rows.getContent().stream().map(WalletWithdrawal::getCustomerId).distinct().toList()).stream()
                .collect(Collectors.toMap(CustomerProfile::getCustomerId, Function.identity()));
        Map<Integer, String> names = accountDirectory.displayNames(
                rows.getContent().stream().map(WalletWithdrawal::getProcessedByAccountId).filter(Objects::nonNull).toList());
        return PageResponse.from(rows, row -> adminView(row, customers.get(row.getCustomerId()),
                row.getProcessedByAccountId() == null ? null : names.get(row.getProcessedByAccountId())));
    }

    private AdminWithdrawalView adminView(WalletWithdrawal withdrawal) {
        String processedBy = withdrawal.getProcessedByAccountId() == null ? null
                : accountDirectory.displayNames(List.of(withdrawal.getProcessedByAccountId())).get(withdrawal.getProcessedByAccountId());
        return adminView(withdrawal, customerProfileRepository.findById(withdrawal.getCustomerId()).orElse(null), processedBy);
    }

    private static AdminWithdrawalView adminView(WalletWithdrawal w, CustomerProfile customer, String processedBy) {
        return new AdminWithdrawalView(w.getWithdrawalId(), w.getWithdrawalCode(), w.getCustomerId(),
                customer == null ? null : customer.getCustomerCode(), customer == null ? null : customer.getFullName(),
                customer == null ? null : customer.getPhone(), w.getAmount(), w.getFee(), w.getStatus(),
                WalletLabels.withdrawal(w.getStatus()), w.getBankCode(), w.getBankName(), w.getAccountNumber(),
                w.getAccountHolder(), w.getRejectReason(), w.getTransferReference(), processedBy, w.getCreatedAt(),
                w.getProcessedAt());
    }

    private WithdrawalView view(WalletWithdrawal w) {
        return new WithdrawalView(w.getWithdrawalId(), w.getWithdrawalCode(), w.getAmount(), w.getFee(), w.getStatus(),
                WalletLabels.withdrawal(w.getStatus()), w.getBankCode(), w.getBankName(),
                Masking.accountNumber(w.getAccountNumber()), w.getAccountHolder(), w.getRejectReason(),
                w.getTransferReference(), w.getCreatedAt(), w.getProcessedAt());
    }

    private static Sort newestFirst() {
        return Sort.by(Sort.Direction.DESC, "createdAt", "withdrawalId");
    }

    private static BadRequestException amountError(String message) {
        return new BadRequestException(message, List.of(new FieldErrorResponse("amount", message)));
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
    }
}
