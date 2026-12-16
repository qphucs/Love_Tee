package com.lovetee.wallet.dto;

import com.lovetee.wallet.gateway.TopupInstruction;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/** Requests and views of Ví LoveTee, the bank accounts and the payment webhook. Money is VND without decimals. */
public final class WalletDtos {

    private WalletDtos() {
    }

    // ---------------------------------------------------------------- wallet

    /** Limits shown next to the inputs; topupOpen = the shop has set its receiving account. */
    public record Limits(BigDecimal topupMin, BigDecimal topupMax, BigDecimal step, int maxPendingTopups,
                         BigDecimal withdrawMin, int withdrawDailyCount, BigDecimal withdrawDailyAmount,
                         BigDecimal withdrawFee, int maxBankAccounts, boolean topupOpen) {
    }

    public record WalletOverview(BigDecimal balance, BigDecimal totalTopup, BigDecimal totalWithdrawn,
                                 long pendingWithdrawalCount, BigDecimal pendingWithdrawalAmount, long pendingTopupCount,
                                 String provider, boolean demoMode, Limits limits) {
    }

    public record TransactionView(Integer transactionId, String type, String typeLabel, BigDecimal amount,
                                  BigDecimal balanceAfter, String referenceType, Integer referenceId, String referenceCode,
                                  String note, LocalDateTime createdAt) {
    }

    // ---------------------------------------------------------------- top-up

    @Data
    public static class TopupRequest {
        @NotNull(message = "Vui lòng nhập số tiền nạp")
        private BigDecimal amount;
    }

    /** Demo only: the amount actually "transferred" (empty = exactly the order amount; another amount = mismatch). */
    @Data
    public static class SimulatePaidRequest {
        private BigDecimal amount;
    }

    /** instruction: only while the order waits for the money. */
    public record TopupView(Integer topupId, String topupCode, BigDecimal amount, String status, String statusLabel,
                            BigDecimal receivedAmount, boolean latePayment, LocalDateTime expiresAt,
                            LocalDateTime completedAt, LocalDateTime createdAt, TopupInstruction instruction,
                            boolean canSimulate) {
    }

    public record AdminTopupView(Integer topupId, String topupCode, Long customerId, String customerCode,
                                 String customerName, BigDecimal amount, String status, String statusLabel,
                                 String provider, String providerTransactionId, BigDecimal receivedAmount,
                                 boolean latePayment, String adminNote, LocalDateTime expiresAt,
                                 LocalDateTime completedAt, LocalDateTime createdAt) {
    }

    /** Answer of the webhook: result matched | mismatch | late | unmatched; duplicate = already received before. */
    public record WebhookResult(String result, boolean duplicate, String topupCode) {
    }

    // ---------------------------------------------------------------- withdrawal

    @Data
    public static class WithdrawalRequest {
        @NotNull(message = "Vui lòng nhập số tiền rút")
        private BigDecimal amount;

        @NotNull(message = "Vui lòng chọn tài khoản nhận tiền")
        private Integer bankAccountId;

        @NotBlank(message = "Vui lòng nhập mật khẩu hiện tại")
        private String currentPassword;
    }

    public record WithdrawalView(Integer withdrawalId, String withdrawalCode, BigDecimal amount, BigDecimal fee,
                                 String status, String statusLabel, String bankCode, String bankName,
                                 String accountNumberMasked, String accountHolder, String rejectReason,
                                 String transferReference, LocalDateTime createdAt, LocalDateTime processedAt) {
    }

    public record AdminWithdrawalView(Integer withdrawalId, String withdrawalCode, Long customerId, String customerCode,
                                      String customerName, String customerPhone, BigDecimal amount, BigDecimal fee,
                                      String status, String statusLabel, String bankCode, String bankName,
                                      String accountNumber, String accountHolder, String rejectReason,
                                      String transferReference, String processedByName, LocalDateTime createdAt,
                                      LocalDateTime processedAt) {
    }

    @Data
    public static class CompleteWithdrawalRequest {
        @NotBlank(message = "Vui lòng nhập mã giao dịch chuyển khoản")
        @Size(max = 100, message = "Mã giao dịch tối đa 100 ký tự")
        private String transferReference;
    }

    @Data
    public static class RejectRequest {
        @NotBlank(message = "Vui lòng nhập lý do từ chối")
        @Size(max = 255, message = "Lý do tối đa 255 ký tự")
        private String reason;

        /** Required for an approved request: the admin states no money has been transferred for it. */
        private boolean confirmNotTransferred;
    }

    // ---------------------------------------------------------------- bank accounts

    public record BankView(String code, String bin, String shortName, String name) {
    }

    @Data
    public static class BankAccountRequest {
        @NotBlank(message = "Vui lòng chọn ngân hàng")
        private String bankCode;

        @NotBlank(message = "Vui lòng nhập số tài khoản")
        @Pattern(regexp = "^\\d{6,19}$", message = "Số tài khoản gồm 6–19 chữ số")
        private String accountNumber;

        @NotBlank(message = "Vui lòng nhập tên chủ tài khoản")
        @Size(max = 100, message = "Tên chủ tài khoản tối đa 100 ký tự")
        private String accountHolder;

        @NotBlank(message = "Vui lòng nhập mật khẩu hiện tại")
        private String currentPassword;
    }

    /** Only isActive=false (removal); a removed account is linked again with POST. */
    @Data
    public static class RemoveBankAccountRequest {
        @NotNull(message = "Vui lòng chọn trạng thái")
        @jakarta.validation.constraints.AssertFalse(message = "Chỉ gỡ được tài khoản; muốn dùng lại hãy liên kết lại")
        private Boolean isActive;

        @NotBlank(message = "Vui lòng nhập mật khẩu hiện tại")
        private String currentPassword;
    }

    @Data
    public static class BankStatusRequest {
        @NotBlank(message = "Vui lòng chọn trạng thái")
        @Pattern(regexp = "^(verified|rejected)$", message = "Trạng thái là verified hoặc rejected")
        private String status;
    }

    /** Customer view: the number is masked (****6789). */
    public record BankAccountView(Integer bankAccountId, String bankCode, String bankName, String accountNumberMasked,
                                  String accountHolder, boolean isDefault, String status, String statusLabel,
                                  LocalDateTime verifiedAt, LocalDateTime createdAt, boolean canSimulateVerify) {
    }

    /** Admin view: full number (refund by transfer, withdrawals). */
    public record AdminBankAccountView(Integer bankAccountId, String bankCode, String bankName, String accountNumber,
                                       String accountHolder, boolean isDefault, String status, String statusLabel,
                                       LocalDateTime verifiedAt, LocalDateTime createdAt) {
    }

    // ---------------------------------------------------------------- admin

    /** What waits for the admin (dashboard card, header of "Ví & giao dịch"). */
    public record AdminWalletSummary(long pendingWithdrawals, long approvedWithdrawals, BigDecimal waitingWithdrawalAmount,
                                     long mismatchTopups, long lateTopups30Days, long unmatchedTransfers30Days,
                                     BigDecimal totalWalletBalance, long openTransfers, long pendingRefunds,
                                     BigDecimal pendingRefundAmount) {
    }

    /**
     * A top-up whose transferred amount differed from the order: credit = add the amount really received to the
     * wallet; close = the shop gave the money back outside LoveTee (note says how). The note is required.
     */
    @Data
    public static class ResolveTopupRequest {
        @NotBlank(message = "Vui lòng chọn cách xử lý")
        @Pattern(regexp = "^(credit|close)$", message = "Cách xử lý là credit (cộng số tiền thực nhận) hoặc close (đã hoàn lại cho khách)")
        private String action;

        @NotBlank(message = "Vui lòng nhập ghi chú xử lý")
        @Size(max = 255, message = "Ghi chú tối đa 255 ký tự")
        private String note;
    }

    /** A transfer reported by the payment provider (payment_webhook_events), for reconciliation. */
    public record AdminTransferView(Integer eventId, String provider, String providerTransactionId, BigDecimal amount,
                                    String content, String receivingAccount, LocalDateTime transactionTime, String result,
                                    Integer topupId, String topupCode, LocalDateTime receivedAt,
                                    Long invoiceId, String invoiceCode, boolean needsAction,
                                    Long suggestedCustomerId, String suggestedCustomerCode, String suggestedCustomerName,
                                    boolean suggestedCustomerHasWallet,
                                    String resolution, String resolutionLabel, String resolvedCustomerCode,
                                    String resolvedCustomerName, String resolutionReference, String resolutionNote,
                                    String resolvedBy, LocalDateTime resolvedAt) {
    }

    /**
     * Settling a transfer no order took. wallet = credit it to the customer's Ví LoveTee (customerCode required);
     * bank = the shop sent it back by bank (reference required, used once); note = only recorded (e.g. the admin
     * confirmed the order by hand, or it is not a customer's money).
     */
    @Data
    public static class ResolveTransferRequest {
        @NotBlank(message = "Vui lòng chọn cách xử lý")
        @Pattern(regexp = "^(wallet|bank|note)$", message = "Cách xử lý là wallet, bank hoặc note")
        private String action;

        @Size(max = 50, message = "Mã khách tối đa 50 ký tự")
        private String customerCode;

        @Size(max = 100, message = "Mã giao dịch tối đa 100 ký tự")
        private String reference;

        @NotBlank(message = "Vui lòng nhập ghi chú xử lý")
        @Size(max = 255, message = "Ghi chú tối đa 255 ký tự")
        private String note;
    }

    @Data
    public static class AdjustRequest {
        /** Signed: + adds to the wallet, - takes from it. */
        @NotNull(message = "Vui lòng nhập số tiền điều chỉnh")
        private BigDecimal amount;

        @NotBlank(message = "Vui lòng nhập lý do điều chỉnh")
        @Size(max = 255, message = "Lý do tối đa 255 ký tự")
        private String reason;
    }

    public record CustomerWalletView(Long customerId, BigDecimal balance, BigDecimal totalTopup, BigDecimal totalWithdrawn,
                                     long pendingWithdrawalCount, List<TransactionView> recentTransactions,
                                     List<AdminBankAccountView> bankAccounts) {
    }

    // ---------------------------------------------------------------- spending

    public record MonthPoint(String month, BigDecimal amount, long orders) {
    }

    public record MethodShare(String method, String label, BigDecimal amount, double percent) {
    }

    public record SpendingView(LocalDate from, LocalDate to, long orderCount, BigDecimal totalSpent,
                               BigDecimal averageOrder, BigDecimal voucherSavings, List<MonthPoint> months,
                               List<MethodShare> methods) {
    }
}
