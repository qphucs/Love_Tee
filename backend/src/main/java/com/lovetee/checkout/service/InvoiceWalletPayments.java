package com.lovetee.checkout.service;

import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.entity.PaymentTransaction;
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
    private final Clock clock;

    /** Minutes an online order keeps its goods while it waits for a bank transfer (lovetee.order.payment-hold-minutes). */
    @Value("${lovetee.order.payment-hold-minutes:120}")
    private long paymentHoldMinutes = 120;

    /** Methods that are paid by a transfer the shop must receive: the order is held only for a limited time. */
    private static final Set<String> TRANSFER_METHODS = Set.of(BANK_TRANSFER, "vnpay", "momo");

    /** How the admin gives the money of a refunded invoice back. method: wallet | bank_transfer (null = record only). */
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

    /** Cancelled invoice: everything already paid (wallet part, confirmed transfer) goes back to the wallet. Returns the amount given back (0 when none). */
    public BigDecimal reverseOnCancel(Invoice invoice, Integer actorAccountId) {
        BigDecimal reversed = BigDecimal.ZERO;
        for (PaymentTransaction transaction : invoice.getTransactions()) {
            if ("success".equals(transaction.getStatus())) {
                transaction.setStatus("refunded");
                reversed = reversed.add(transaction.getAmount());
            }
        }
        if (reversed.signum() > 0) {
            walletService.credit(invoice.getCustomerId(), new WalletService.Entry(WalletTransactionType.PAYMENT_REVERSAL,
                    reversed, invoice.getInvoiceId().intValue(), "Hoàn tiền đơn huỷ " + invoice.getInvoiceCode(), actorAccountId));
            invoice.setPaymentStatus("refunded");
        }
        return reversed;
    }

    /**
     * Refund of a completed invoice (admin). The money paid from the wallet always returns to the wallet; the rest goes
     * to the wallet ("Hoàn vào ví") or is transferred to a verified linked account with the bank's reference
     * ("Chuyển khoản"). Returns a sentence for the invoice history, null when no money moved here.
     */
    public String refund(Invoice invoice, RefundInstruction instruction, Integer actorAccountId) {
        String method = instruction == null ? null : instruction.method();
        if (method != null && !WALLET.equals(method) && !BANK_TRANSFER.equals(method)) {
            throw new BadRequestException("Cách hoàn tiền là wallet (vào ví) hoặc bank_transfer (chuyển khoản)");
        }
        BigDecimal walletPaid = sum(invoice, tx -> WALLET.equals(tx.getPaymentMethod()) && "success".equals(tx.getStatus()));
        BigDecimal otherPaid = sum(invoice, tx -> !WALLET.equals(tx.getPaymentMethod()) && "success".equals(tx.getStatus()));
        List<String> done = new ArrayList<>();

        if (WALLET.equals(method)) {
            requireWallet(invoice);
            BigDecimal amount = walletPaid.add(otherPaid);
            if (amount.signum() > 0) {
                credit(invoice, amount, actorAccountId);
                done.add("Hoàn " + MoneyFormat.vnd(amount) + " vào Ví LoveTee");
            }
            return done.isEmpty() ? null : String.join("; ", done);
        }
        String transferred = null;
        if (BANK_TRANSFER.equals(method) && otherPaid.signum() > 0) { // checked before any money moves
            if (invoice.getCustomerId() == null || instruction.bankAccountId() == null) {
                throw new BadRequestException("Chọn tài khoản ngân hàng của khách để hoàn chuyển khoản",
                        List.of(new FieldErrorResponse("refundBankAccountId", "Bắt buộc khi hoàn chuyển khoản")));
            }
            if (instruction.transferReference() == null || instruction.transferReference().isBlank()) {
                throw new BadRequestException("Nhập mã giao dịch chuyển khoản hoàn tiền",
                        List.of(new FieldErrorResponse("refundTransferReference", "Bắt buộc khi hoàn chuyển khoản")));
            }
            CustomerBankAccount account = bankAccountService.verifiedAccount(invoice.getCustomerId(), instruction.bankAccountId());
            transferred = "Hoàn chuyển khoản " + MoneyFormat.vnd(otherPaid) + " tới " + account.getBankName() + " "
                    + Masking.accountNumber(account.getAccountNumber()) + " – mã GD " + instruction.transferReference().trim();
        }
        if (walletPaid.signum() > 0) {
            credit(invoice, walletPaid, actorAccountId);
            done.add("Hoàn " + MoneyFormat.vnd(walletPaid) + " (phần trả bằng ví) vào Ví LoveTee");
        }
        if (transferred != null) {
            done.add(transferred);
        }
        return done.isEmpty() ? null : String.join("; ", done);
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
