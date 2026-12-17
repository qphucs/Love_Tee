package com.lovetee.checkout.service;

import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.entity.InvoiceRefund;
import com.lovetee.checkout.entity.PaymentTransaction;
import com.lovetee.checkout.repository.InvoiceRefundRepository;
import com.lovetee.checkout.repository.PaymentTransactionRepository;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.response.FieldErrorResponse;
import com.lovetee.common.util.Masking;
import com.lovetee.common.util.MoneyFormat;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.wallet.entity.CustomerBankAccount;
import com.lovetee.wallet.entity.WalletTransactionType;
import com.lovetee.wallet.service.BankAccountService;
import com.lovetee.wallet.service.WalletService;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.function.Predicate;

/**
 * Ví LoveTee inside invoices: an online order paid partly (or fully) from the wallet, the wallet part given back when
 * the order is cancelled, and the admin refund into the wallet or by bank transfer. The wallet part is a 'wallet'
 * payment transaction, successful at once; the money moves through WalletService in the invoice's transaction.
 */
@Component
@RequiredArgsConstructor
public class InvoiceWalletPayments {

    public static final String WALLET = "wallet";
    public static final String BANK_TRANSFER = "bank_transfer";

    private final WalletService walletService;
    private final BankAccountService bankAccountService;
    private final CustomerProfileRepository customerProfileRepository;
    private final PaymentTransactionRepository paymentTransactions;
    private final InvoiceRefundRepository refundRepository;
    private final com.lovetee.wallet.service.BankReferenceGuard referenceGuard;
    private final Clock clock;

    /** Minutes an online order keeps its goods while it waits for a bank transfer (lovetee.order.payment-hold-minutes). */
    @Value("${lovetee.order.payment-hold-minutes:120}")
    private long paymentHoldMinutes = 120;

    /** Methods that are paid by a transfer the shop must receive: the order is held only for a limited time. */
    private static final Set<String> TRANSFER_METHODS = Set.of(BANK_TRANSFER, "vnpay", "momo");

    /**
     * How the money of a cancelled or refunded invoice goes back. method: wallet | bank_transfer (null = wallet when
     * cancelling, record only when refunding). bank_transfer names a verified account of the customer; the reference is
     * the bank's code of a transfer already made (cancel: optional, the refund then waits for the admin's transfer).
     */
    public record RefundInstruction(String method, Integer bankAccountId, String transferReference) {
    }

    /**
     * Payment transactions of a new online invoice: the wallet part (successful, paid now) and the rest with the other
     * method (pending). walletAmount null = 0, or the whole total when the method is "wallet". The balance is checked
     * here for a clear message; the real debit happens in chargeWallet under the wallet lock.
     */
    public void addPayments(Invoice invoice, Long customerId, BigDecimal walletAmount, String method) {
        BigDecimal total = invoice.getGrandTotal();
        BigDecimal wallet = walletAmount == null && WALLET.equals(method) ? total : walletAmount == null ? BigDecimal.ZERO : walletAmount;
        if (wallet.signum() < 0 || wallet.stripTrailingZeros().scale() > 0) {
            throw walletError("Số tiền dùng ví phải là số nguyên đồng, không âm");
        }
        if (wallet.compareTo(total) > 0) {
            throw walletError("Số tiền dùng ví (" + MoneyFormat.vnd(wallet) + ") vượt quá tổng đơn (" + MoneyFormat.vnd(total) + ")");
        }
        BigDecimal rest = total.subtract(wallet);
        if (wallet.signum() > 0) {
            BigDecimal balance = walletService.balance(customerId);
            if (balance.compareTo(wallet) < 0) {
                throw walletError("Số dư ví không đủ: hiện có " + MoneyFormat.vnd(balance) + ", đơn cần " + MoneyFormat.vnd(wallet)
                        + " từ ví. Hãy nạp thêm hoặc giảm số tiền dùng ví.");
            }
            invoice.addTransaction(PaymentTransaction.builder()
                    .paymentMethod(WALLET)
                    .amount(wallet)
                    .status("success")
                    .paidAt(now())
                    .transactionNote("Trừ Ví LoveTee")
                    .build());
        }
        if (rest.signum() > 0 || wallet.signum() == 0) {
            String other = method == null || WALLET.equals(method) ? "cod" : method;
            if (rest.signum() > 0 && WALLET.equals(method)) {
                throw new BadRequestException("Vui lòng chọn cách thanh toán phần còn lại (" + MoneyFormat.vnd(rest) + ")");
            }
            invoice.addTransaction(PaymentTransaction.builder()
                    .paymentMethod(other)
                    .amount(rest)
                    .status("pending")
                    .build());
            if (TRANSFER_METHODS.contains(other)) {
                // the goods are held only while the transfer is awaited; the expiry job cancels the order afterwards
                invoice.setPaymentExpiresAt(now().plusMinutes(paymentHoldMinutes));
            }
        }
        invoice.setPaymentStatus(wallet.signum() == 0 ? "unpaid" : rest.signum() == 0 ? "paid" : "partial");
    }

    /** After the invoice is saved: the wallet part leaves the wallet (400 when the balance became too small meanwhile). */
    public void chargeWallet(Invoice invoice, Integer actorAccountId) {
        BigDecimal wallet = sum(invoice, tx -> WALLET.equals(tx.getPaymentMethod()) && "success".equals(tx.getStatus()));
        if (wallet.signum() > 0) {
            walletService.debit(invoice.getCustomerId(), new WalletService.Entry(WalletTransactionType.PAYMENT_OUT, wallet,
                    invoice.getInvoiceId().intValue(), "Thanh toán đơn " + invoice.getInvoiceCode(), actorAccountId));
        }
    }

    /** True when a transfer is still awaited: bank transfer / gateway payment not yet received. */
    public static boolean waitsForTransfer(Invoice invoice) {
        return invoice.getTransactions().stream()
                .anyMatch(transaction -> TRANSFER_METHODS.contains(transaction.getPaymentMethod()) && "pending".equals(transaction.getStatus()));
    }

    /** Amount the customer still has to transfer (pending transfer payments; 0 when none). */
    public static BigDecimal awaitedTransfer(Invoice invoice) {
        return sum(invoice, transaction -> TRANSFER_METHODS.contains(transaction.getPaymentMethod()) && "pending".equals(transaction.getStatus()));
    }

    /**
     * The shop has received the awaited transfer (checked against the bank statement by a staff member): the pending
     * transfer payments become successful with the bank reference, the invoice becomes paid and keeps its goods without
     * a time limit. Returns the amount received. 409 when no transfer is awaited, 400 when the reference was used.
     */
    public BigDecimal confirmTransfer(Invoice invoice, String reference) {
        return confirmTransfer(invoice, reference, null);
    }

    /** Same, with the amount read on the bank statement: it must equal what the order awaits (null = not checked). */
    public BigDecimal confirmTransfer(Invoice invoice, String reference, BigDecimal statementAmount) {
        if (reference == null || reference.isBlank()) {
            throw new BadRequestException("Vui lòng nhập mã giao dịch ngân hàng");
        }
        BigDecimal awaited = awaitedTransfer(invoice);
        if (statementAmount != null && awaited.signum() > 0 && statementAmount.compareTo(awaited) != 0) {
            throw new BadRequestException("Số tiền nhận " + MoneyFormat.vnd(statementAmount) + " khác số tiền đơn đang chờ "
                    + MoneyFormat.vnd(awaited) + ", hãy kiểm tra lại sao kê (chuyển thiếu / thừa thì xử lý với khách trước)");
        }
        String bankReference = reference.trim();
        if (paymentTransactions.existsByProviderTransactionId(bankReference)) {
            throw new BadRequestException("Mã giao dịch " + bankReference + " đã được dùng cho một khoản thanh toán khác");
        }
        BigDecimal received = BigDecimal.ZERO;
        LocalDateTime now = now();
        boolean first = true;
        for (PaymentTransaction transaction : invoice.getTransactions()) {
            if (TRANSFER_METHODS.contains(transaction.getPaymentMethod()) && "pending".equals(transaction.getStatus())) {
                transaction.setStatus("success");
                transaction.setPaidAt(now);
                if (first) { // one bank reference identifies one bank transaction
                    transaction.setProviderTransactionId(bankReference);
                    first = false;
                }
                transaction.setTransactionNote("Đã nhận chuyển khoản – mã GD " + bankReference);
                received = received.add(transaction.getAmount());
            }
        }
        if (received.signum() == 0) {
            throw new ConflictException("Đơn này không có khoản chuyển khoản nào đang chờ");
        }
        BigDecimal paid = sum(invoice, transaction -> "success".equals(transaction.getStatus()));
        invoice.setPaymentStatus(paid.compareTo(invoice.getGrandTotal()) >= 0 ? "paid" : "partial");
        invoice.setPaymentExpiresAt(null);
        return received;
    }

    /**
     * Cancelled invoice: everything already paid goes back. The part paid from the wallet returns to the wallet; the
     * rest (a confirmed bank transfer) goes to the wallet, or, when the customer chose so, to a verified bank account of
     * theirs: a refund slip waits for the admin's transfer (completed at once when the reference is already known).
     * Returns a sentence for the invoice history, null when nothing was paid.
     */
    public String reverseOnCancel(Invoice invoice, RefundInstruction instruction, Integer actorAccountId) {
        String method = instruction == null || instruction.method() == null || instruction.method().isBlank()
                ? WALLET : instruction.method().trim();
        if (!WALLET.equals(method) && !BANK_TRANSFER.equals(method)) {
            throw new BadRequestException("Cách nhận tiền hoàn là wallet (vào ví) hoặc bank_transfer (về tài khoản ngân hàng)");
        }
        BigDecimal walletPaid = sum(invoice, tx -> WALLET.equals(tx.getPaymentMethod()) && "success".equals(tx.getStatus()));
        BigDecimal otherPaid = sum(invoice, tx -> !WALLET.equals(tx.getPaymentMethod()) && "success".equals(tx.getStatus()));
        if (walletPaid.add(otherPaid).signum() == 0) {
            return null;
        }
        CustomerBankAccount account = null;
        String reference = null;
        if (BANK_TRANSFER.equals(method) && otherPaid.signum() > 0) { // checked before any money moves
            if (invoice.getCustomerId() == null || instruction.bankAccountId() == null) {
                throw new BadRequestException("Chọn tài khoản ngân hàng đã xác minh để nhận tiền hoàn",
                        List.of(new FieldErrorResponse("refundBankAccountId", "Bắt buộc khi hoàn về ngân hàng")));
            }
            account = bankAccountService.verifiedAccount(invoice.getCustomerId(), instruction.bankAccountId());
            reference = blankToNull(instruction.transferReference());
            requireUnusedReference(reference);
        } else if (otherPaid.signum() > 0) {
            requireWallet(invoice);
        }
        invoice.getTransactions().stream().filter(transaction -> "success".equals(transaction.getStatus()))
                .forEach(transaction -> transaction.setStatus("refunded"));
        invoice.setPaymentStatus("refunded");

        List<String> done = new ArrayList<>();
        BigDecimal toWallet = account == null ? walletPaid.add(otherPaid) : walletPaid;
        if (toWallet.signum() > 0) {
            walletService.credit(invoice.getCustomerId(), new WalletService.Entry(WalletTransactionType.PAYMENT_REVERSAL,
                    toWallet, invoice.getInvoiceId().intValue(), "Hoàn tiền đơn huỷ " + invoice.getInvoiceCode(), actorAccountId));
            record(invoice, toWallet, WALLET, null, null, "Huỷ đơn", actorAccountId);
            done.add("đã hoàn " + MoneyFormat.vnd(toWallet) + " vào Ví LoveTee");
        }
        if (account != null) {
            InvoiceRefund slip = record(invoice, otherPaid, BANK_TRANSFER, account, reference, "Huỷ đơn", actorAccountId);
            done.add(reference == null
                    ? "hoàn " + MoneyFormat.vnd(otherPaid) + " về " + account.getBankName() + " "
                            + Masking.accountNumber(account.getAccountNumber()) + " – phiếu " + slip.getRefundCode() + " chờ shop chuyển khoản"
                    : "đã chuyển " + MoneyFormat.vnd(otherPaid) + " về " + account.getBankName() + " "
                            + Masking.accountNumber(account.getAccountNumber()) + " – mã GD " + reference);
        }
        return String.join("; ", done);
    }

    /** A part of an online order given back (goods returned): the slip and a sentence for the history. */
    public record GivenBack(InvoiceRefund slip, String sentence) {
    }

    /**
     * Money of goods returned from an online order: to the wallet at once, or to a verified bank account of the
     * customer (the slip waits for the shop's transfer unless the bank reference is already known, used once).
     */
    public GivenBack refundReturn(Invoice invoice, BigDecimal amount, RefundInstruction instruction, String reason,
                                  Integer actorAccountId) {
        String method = instruction == null || instruction.method() == null ? "" : instruction.method().trim();
        if (WALLET.equals(method)) {
            requireWallet(invoice);
            credit(invoice, amount, actorAccountId);
            InvoiceRefund slip = record(invoice, amount, WALLET, null, null, reason, actorAccountId);
            return new GivenBack(slip, "hoàn " + MoneyFormat.vnd(amount) + " vào Ví LoveTee");
        }
        if (!BANK_TRANSFER.equals(method)) {
            throw new BadRequestException("Cách hoàn tiền là wallet (vào ví) hoặc bank_transfer (chuyển khoản)");
        }
        if (invoice.getCustomerId() == null || instruction.bankAccountId() == null) {
            throw new BadRequestException("Chọn tài khoản ngân hàng đã xác minh của khách",
                    List.of(new FieldErrorResponse("refundBankAccountId", "Bắt buộc khi hoàn chuyển khoản")));
        }
        CustomerBankAccount account = bankAccountService.verifiedAccount(invoice.getCustomerId(), instruction.bankAccountId());
        String reference = blankToNull(instruction.transferReference());
        requireUnusedReference(reference);
        InvoiceRefund slip = record(invoice, amount, BANK_TRANSFER, account, reference, reason, actorAccountId);
        String to = account.getBankName() + " " + Masking.accountNumber(account.getAccountNumber());
        return new GivenBack(slip, reference == null
                ? "hoàn " + MoneyFormat.vnd(amount) + " về " + to + " – phiếu " + slip.getRefundCode() + " chờ shop chuyển khoản"
                : "đã chuyển " + MoneyFormat.vnd(amount) + " về " + to + " – mã GD " + reference);
    }

    /** Money of goods returned at the counter, paid in cash from the drawer: the slip is completed at once. */
    public GivenBack refundCash(Invoice invoice, BigDecimal amount, String reason, Integer actorAccountId) {
        InvoiceRefund slip = record(invoice, amount, InvoiceRefund.CASH, null, null, reason, actorAccountId);
        return new GivenBack(slip, "trả " + MoneyFormat.vnd(amount) + " tiền mặt tại quầy");
    }

    /** A refund slip of the invoice: wallet ones and bank ones with a reference are completed at once. */
    private InvoiceRefund record(Invoice invoice, BigDecimal amount, String method, CustomerBankAccount account,
                                 String reference, String reason, Integer actorAccountId) {
        LocalDateTime now = LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
        boolean completed = WALLET.equals(method) || InvoiceRefund.CASH.equals(method) || reference != null;
        return refundRepository.saveAndFlush(InvoiceRefund.builder()
                .invoiceId(invoice.getInvoiceId())
                .customerId(invoice.getCustomerId())
                .amount(amount)
                .method(method)
                .status(completed ? InvoiceRefund.COMPLETED : InvoiceRefund.PENDING)
                .reason(reason)
                .bankAccountId(account == null ? null : account.getBankAccountId())
                .bankCode(account == null ? null : account.getBankCode())
                .bankName(account == null ? null : account.getBankName())
                .accountNumber(account == null ? null : account.getAccountNumber())
                .accountHolder(account == null ? null : account.getAccountHolder())
                .transferReference(reference)
                .createdByAccountId(actorAccountId)
                .createdAt(now)
                .processedByAccountId(completed ? actorAccountId : null)
                .completedAt(completed ? now : null)
                .build());
    }

    /** A bank reference proves one transfer: it cannot be given for a second payment out of the shop. */
    void requireUnusedReference(String reference) {
        referenceGuard.requireUnused(reference);
    }

    /**
     * A counter return paid back by transfer: the customer (often a walk-in) gave the account at the counter; the slip
     * waits until the admin has transferred the money and enters the bank reference.
     */
    public InvoiceRefund recordCounterTransfer(Invoice invoice, BigDecimal amount, String bankName, String accountNumber,
                                               String accountHolder, String reason, Integer actorAccountId) {
        return refundRepository.saveAndFlush(InvoiceRefund.builder()
                .invoiceId(invoice.getInvoiceId())
                .customerId(invoice.getCustomerId())
                .amount(amount)
                .method(BANK_TRANSFER)
                .status(InvoiceRefund.PENDING)
                .reason(reason)
                .bankName(bankName)
                .accountNumber(accountNumber)
                .accountHolder(accountHolder)
                .createdByAccountId(actorAccountId)
                .createdAt(LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS))
                .build());
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private void requireWallet(Invoice invoice) {
        boolean online = invoice.getCustomerId() != null && customerProfileRepository.findById(invoice.getCustomerId())
                .map(profile -> profile.getAccountId() != null).orElse(false);
        if (!online) {
            throw new BadRequestException("Khách này không có Ví LoveTee (khách tại quầy). Hãy chọn hoàn chuyển khoản.");
        }
    }

    private void credit(Invoice invoice, BigDecimal amount, Integer actorAccountId) {
        walletService.credit(invoice.getCustomerId(), new WalletService.Entry(WalletTransactionType.REFUND_IN, amount,
                invoice.getInvoiceId().intValue(), "Hoàn tiền đơn " + invoice.getInvoiceCode(), actorAccountId));
    }

    private static BigDecimal sum(Invoice invoice, Predicate<PaymentTransaction> filter) {
        return invoice.getTransactions().stream().filter(filter).map(PaymentTransaction::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private static BadRequestException walletError(String message) {
        return new BadRequestException(message, List.of(new FieldErrorResponse("walletAmount", message)));
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
    }
}
