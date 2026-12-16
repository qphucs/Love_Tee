package com.lovetee.checkout.service;

import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.entity.InvoiceHistory;
import com.lovetee.checkout.entity.InvoiceStatus;
import com.lovetee.checkout.entity.PaymentTransaction;
import com.lovetee.checkout.repository.InvoiceHistoryRepository;
import com.lovetee.checkout.repository.InvoiceRepository;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ForbiddenException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.util.MoneyFormat;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.notification.entity.NotificationRefType;
import com.lovetee.notification.entity.NotificationType;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.voucher.service.VoucherService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Objects;

/**
 * Single place where invoice statuses change (store staff, admin and customer cancellation).
 * Every change: lock the invoice row, check the transition, move stock / settle COD / refund when needed,
 * update the invoice, write invoice_histories (with the account that made the change) and notify the customer —
 * all in one transaction. Cancelling an invoice of a custom request does not touch the request: it stays approved
 * so the customer can order again while the quote is valid.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class InvoiceStatusService {

    private static final int NOTE_MAX = 1000;

    /** Online order: the admin may refund a delivered order only within this many days after delivery. */
    public static final int RETURN_WINDOW_DAYS = 3;

    private final InvoiceRepository invoiceRepository;
    private final InvoiceHistoryRepository historyRepository;
    private final InvoiceStockService stockService;
    private final CustomerProfileRepository customerProfileRepository;
    private final NotificationService notificationService;
    private final VoucherService voucherService;
    private final InvoiceWalletPayments walletPayments;
    private final com.lovetee.pos.repository.PosReturnRepository returnRepository;
    private final Clock clock;

    /**
     * A status change asked by the shop. carrierName (one of {@link ShippingCarrier}) is required to move an online
     * order to shipping, its tracking code is generated (trackingCode is ignored, kept for older clients);
     * refund says how the admin gives the money of a refunded invoice back.
     */
    public record ShopChange(String targetCode, String note, String carrierName, String trackingCode,
                             InvoiceWalletPayments.RefundInstruction refund) {

        public ShopChange(String targetCode, String note, String carrierName, String trackingCode) {
            this(targetCode, note, carrierName, trackingCode, null);
        }
    }

    /**
     * Status change by store staff or the admin (PUT /staff/invoices/{id}/status, PUT /admin/invoices/{id}/status).
     * Only the admin confirms, cancels and refunds; staff move a confirmed order to shipping and completed. The caller
     * checks that the invoice is in the actor's scope.
     */
    public Invoice changeStatusByShop(Invoice locked, ShopChange change, Integer actorAccountId, boolean admin) {
        InvoiceStatus target = InvoiceStatus.fromCode(change.targetCode())
                .orElseThrow(() -> new BadRequestException("Trạng thái hóa đơn không hợp lệ: " + change.targetCode()));
        InvoiceStatus current = currentStatus(locked);
        if (InvoiceStatusPolicy.isAdminOnly(target) && !admin) {
            throw new ForbiddenException(switch (target) {
                case CONFIRMED -> "Chỉ quản trị viên được xác nhận đơn hàng";
                case CANCELLED -> "Chỉ quản trị viên được hủy đơn hàng";
                default -> "Chỉ quản trị viên được hoàn tiền hóa đơn";
            });
        }
        if (!InvoiceStatusPolicy.canChange(current, target, locked.isPos(), admin)) {
            throw new ConflictException(String.format("Không thể chuyển hóa đơn từ \"%s\" sang \"%s\"",
                    current.getLabel(), target.getLabel()));
        }
        if (target == InvoiceStatus.CONFIRMED && InvoiceWalletPayments.waitsForTransfer(locked)) {
            throw new ConflictException("Đơn đang chờ chuyển khoản: hãy xác nhận đã nhận tiền trước khi xác nhận đơn");
        }
        if (InvoiceStatusPolicy.needsShipment(target)) {
            if (isBlank(change.carrierName())) {
                throw new BadRequestException("Vui lòng chọn đơn vị vận chuyển");
            }
            ShippingCarrier carrier = ShippingCarrier.find(change.carrierName())
                    .orElseThrow(() -> new BadRequestException("Đơn vị vận chuyển không hợp lệ: " + change.carrierName().trim()));
            locked.setCarrierName(carrier.getLabel());
            // generated here: a tracking code sent by the client is ignored
            locked.setTrackingCode(carrier.trackingCode(locked, LocalDate.now(clock)));
        }
        return applyChange(locked, current, target, change.note(), actorAccountId, change.refund());
    }

    /** The invoice row locked until the transaction ends (404 when it does not exist). */
    public Invoice lockInvoice(Long invoiceId) {
        return invoiceRepository.findForUpdate(invoiceId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy hóa đơn #" + invoiceId));
    }

    /** Customer cancels an own invoice (PUT /me/invoices/{id}/cancel); only pending or confirmed. */
    public Invoice cancelByCustomer(Long customerId, Long invoiceId, String reason, Integer actorAccountId) {
        return cancelByCustomer(customerId, invoiceId, reason, null, actorAccountId);
    }

    /** refund: where the money already paid goes (the customer's choice; null = Ví LoveTee). */
    public Invoice cancelByCustomer(Long customerId, Long invoiceId, String reason,
                                    InvoiceWalletPayments.RefundInstruction refund, Integer actorAccountId) {
        Invoice invoice = invoiceRepository.findForUpdate(invoiceId)
                .filter(found -> Objects.equals(found.getCustomerId(), customerId))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn hàng #" + invoiceId));
        InvoiceStatus current = currentStatus(invoice);
        if (invoice.isPos() || !InvoiceStatusPolicy.canCustomerCancel(current)) {
            throw new ConflictException("Đơn hàng đang ở trạng thái \"" + current.getLabel() + "\", không thể hủy");
        }
        String note = isBlank(reason) ? null : "Khách hủy: " + reason.trim();
        // the customer only chooses the destination: a bank reference is the shop's
        InvoiceWalletPayments.RefundInstruction choice = refund == null ? null
                : new InvoiceWalletPayments.RefundInstruction(refund.method(), refund.bankAccountId(), null);
        return applyChange(invoice, current, InvoiceStatus.CANCELLED, note, actorAccountId, choice);
    }

    /**
     * The shop received the bank transfer an online order waits for (PUT …/{id}/payment/confirm). The order keeps its
     * goods without a limit and can be confirmed. A cancelled (for example expired) order cannot be paid any more: the
     * money, if it really arrived, is given back by the shop outside the order.
     */
    public Invoice confirmPayment(Invoice locked, String bankReference, Integer actorAccountId) {
        return confirmPayment(locked, bankReference, null, actorAccountId);
    }

    /**
     * Same, checked against the amount the staff member read on the bank statement (receivedAmount must equal the
     * transfer the order awaits; null = already matched by the bank webhook).
     */
    public Invoice confirmPayment(Invoice locked, String bankReference, BigDecimal receivedAmount, Integer actorAccountId) {
        InvoiceStatus current = currentStatus(locked);
        if (locked.isPos()) {
            throw new ConflictException("Hóa đơn tại quầy đã thanh toán khi bán");
        }
        if (current == InvoiceStatus.CANCELLED || current == InvoiceStatus.REFUNDED) {
            throw new ConflictException("Đơn đã ở trạng thái \"" + current.getLabel() + "\", không thể xác nhận thanh toán");
        }
        BigDecimal received = walletPayments.confirmTransfer(locked, bankReference, receivedAmount);
        locked.setUpdatedAt(now());
        invoiceRepository.save(locked);
        String note = "Đã nhận chuyển khoản " + MoneyFormat.vnd(received) + " – mã GD " + bankReference.trim();
        historyRepository.save(InvoiceHistory.builder()
                .invoiceId(locked.getInvoiceId())
                .statusFrom(current.getCode())
                .statusTo(current.getCode())
                .updatedByAccountId(actorAccountId)
                .note(truncate(note, NOTE_MAX))
                .createdAt(now())
                .build());
        if (locked.getCustomerId() != null) {
            customerProfileRepository.findById(locked.getCustomerId())
                    .map(profile -> profile.getAccountId())
                    .ifPresent(accountId -> notificationService.notify(accountId, NotificationType.INVOICE_STATUS,
                            "Đơn hàng " + locked.getInvoiceCode() + ": đã nhận thanh toán",
                            "Cửa hàng đã nhận " + MoneyFormat.vnd(received) + ". Đơn sẽ được xác nhận sớm.",
                            NotificationRefType.INVOICE, locked.getInvoiceId()));
        }
        log.info("Invoice {} transfer confirmed by account {}: {}", locked.getInvoiceCode(), actorAccountId, received);
        return locked;
    }

    /**
     * Expiry job: an online order that still waits for its bank transfer after payment_expires_at is cancelled (goods
     * released, voucher and wallet part back, customer told). Returns false when nothing was due (already paid, confirmed
     * or cancelled meanwhile: the caller holds the invoice lock, so this is the final state).
     */
    public boolean cancelIfPaymentExpired(Invoice locked) {
        InvoiceStatus current = currentStatus(locked);
        LocalDateTime deadline = locked.getPaymentExpiresAt();
        if (locked.isPos() || current != InvoiceStatus.PENDING || deadline == null || deadline.isAfter(now())
                || !InvoiceWalletPayments.waitsForTransfer(locked)) {
            return false;
        }
        applyChange(locked, current, InvoiceStatus.CANCELLED,
                "Tự động hủy: quá hạn thanh toán chuyển khoản", null, null);
        return true;
    }

    /** First history row of a new invoice: NULL → its first status. */
    public void recordCreation(Invoice invoice, Integer actorAccountId, String note) {
        historyRepository.save(InvoiceHistory.builder()
                .invoiceId(invoice.getInvoiceId())
                .statusFrom(null)
                .statusTo(invoice.getInvoiceStatus())
                .updatedByAccountId(actorAccountId)
                .note(truncate(note, NOTE_MAX))
                .createdAt(now())
                .build());
    }

    private Invoice applyChange(Invoice invoice, InvoiceStatus current, InvoiceStatus target, String note,
                                Integer actorAccountId, InvoiceWalletPayments.RefundInstruction refundInstruction) {
        if (target == InvoiceStatus.CANCELLED && isBlank(note)) {
            throw new BadRequestException("Vui lòng nhập lý do hủy hóa đơn");
        }
        if (target == InvoiceStatus.REFUNDED && isBlank(note)) {
            throw new BadRequestException("Vui lòng nhập lý do hoàn tiền");
        }
        // goods already given back at the counter were refunded there: refunding the whole invoice would pay them twice
        if (target == InvoiceStatus.REFUNDED && returnRepository.existsByInvoiceId(invoice.getInvoiceId().intValue())) {
            throw new ConflictException("Hoá đơn đã có phiếu đổi / trả tại quầy: trả tiếp các món còn lại ở màn Đổi / trả, không hoàn cả hoá đơn");
        }

        if (target == InvoiceStatus.REFUNDED && current == InvoiceStatus.COMPLETED && !invoice.isPos()) {
            LocalDateTime delivered = invoice.getCompletedAt();
            if (delivered == null) {
                throw new ConflictException("Không xác định được ngày giao, không thể hoàn trả đơn này");
            }
            if (now().isAfter(delivered.plusDays(RETURN_WINDOW_DAYS))) {
                throw new ConflictException("Đã quá " + RETURN_WINDOW_DAYS + " ngày kể từ khi giao, không còn hoàn trả đơn online");
            }
        }

        if (InvoiceStatusPolicy.deductsStock(current, target)) {
            stockService.deductForInvoice(invoice, actorAccountId);
        } else if (InvoiceStatusPolicy.restoresStock(current, target)) {
            stockService.restoreForInvoice(invoice, actorAccountId);
        }
        switch (target) {
            case SHIPPING -> invoice.setShippingStatus("shipping");
            case COMPLETED -> {
                invoice.setShippingStatus("delivered");
                invoice.setCompletedAt(now());
                settleCashOnDelivery(invoice);
            }
            case CANCELLED -> {
                if (InvoiceStatusPolicy.isFailedDelivery(current, target)) {
                    invoice.setShippingStatus("returned");
                }
                // the payments never received are closed, the order holds nothing any more
                invoice.getTransactions().stream().filter(transaction -> "pending".equals(transaction.getStatus()))
                        .forEach(transaction -> transaction.setStatus("failed"));
                invoice.setPaymentExpiresAt(null);
                // vouchers of a cancelled invoice go back to their owners when still valid (or are freed for public codes)
                voucherService.releaseVouchersOfInvoice(invoice.getInvoiceId().intValue());
                // what was paid goes back: to the wallet, or to the bank account the customer / admin chose
                String reversed = walletPayments.reverseOnCancel(invoice, refundInstruction, actorAccountId);
                if (reversed != null) {
                    note = note.trim() + " (" + reversed + ")";
                }
            }
            case REFUNDED -> {
                // the order is undone: its vouchers go back to their owners, like a cancelled order
                voucherService.releaseVouchersOfInvoice(invoice.getInvoiceId().intValue());
                String given = walletPayments.refund(invoice, refundInstruction, actorAccountId);
                refund(invoice);
                if (given != null) {
                    note = note.trim() + " – " + given;
                }
            }
            default -> {
            }
        }

        invoice.setInvoiceStatus(target.getCode());
        invoice.setUpdatedAt(now());
        invoiceRepository.save(invoice);

        historyRepository.save(InvoiceHistory.builder()
                .invoiceId(invoice.getInvoiceId())
                .statusFrom(current.getCode())
                .statusTo(target.getCode())
                .updatedByAccountId(actorAccountId)
                .note(truncate(isBlank(note) ? null : note.trim(), NOTE_MAX))
                .createdAt(now())
                .build());

        notifyCustomer(invoice, target, note);
        log.info("Invoice {} status {} -> {} by account {}", invoice.getInvoiceCode(), current.getCode(),
                target.getCode(), actorAccountId);
        return invoice;
    }

    /** COD is collected on delivery: pending COD transactions become successful and the invoice is paid. */
    private void settleCashOnDelivery(Invoice invoice) {
        LocalDateTime now = now();
        for (PaymentTransaction transaction : invoice.getTransactions()) {
            if ("cod".equals(transaction.getPaymentMethod()) && "pending".equals(transaction.getStatus())) {
                transaction.setStatus("success");
                transaction.setPaidAt(now);
            }
        }
        BigDecimal paid = invoice.getTransactions().stream()
                .filter(transaction -> "success".equals(transaction.getStatus()))
                .map(PaymentTransaction::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        if (paid.compareTo(BigDecimal.ZERO) == 0) {
            invoice.setPaymentStatus("unpaid");
        } else if (paid.compareTo(invoice.getGrandTotal()) < 0) {
            invoice.setPaymentStatus("partial");
        } else {
            invoice.setPaymentStatus("paid");
        }
    }

    /** Refund (admin): the money taken is given back; the goods come back to stock in applyChange (restoresStock). */
    private void refund(Invoice invoice) {
        for (PaymentTransaction transaction : invoice.getTransactions()) {
            if ("success".equals(transaction.getStatus())) {
                transaction.setStatus("refunded");
            }
        }
        invoice.setPaymentStatus("refunded");
    }

    private void notifyCustomer(Invoice invoice, InvoiceStatus target, String note) {
        if (invoice.getCustomerId() == null) {
            return;
        }
        customerProfileRepository.findById(invoice.getCustomerId())
                .map(profile -> profile.getAccountId())
                .ifPresent(accountId -> notificationService.notify(
                        accountId,
                        NotificationType.INVOICE_STATUS,
                        "Đơn hàng " + invoice.getInvoiceCode() + ": " + target.getLabel(),
                        target == InvoiceStatus.SHIPPING
                                ? "Đơn vị vận chuyển " + invoice.getCarrierName() + ", mã vận đơn " + invoice.getTrackingCode()
                                : (target == InvoiceStatus.CANCELLED || target == InvoiceStatus.REFUNDED) && !isBlank(note)
                                ? note.trim() : null,
                        NotificationRefType.INVOICE,
                        invoice.getInvoiceId()));
    }

    private static InvoiceStatus currentStatus(Invoice invoice) {
        return InvoiceStatus.fromCode(invoice.getInvoiceStatus())
                .orElseThrow(() -> new ConflictException("Trạng thái hiện tại của hóa đơn không hợp lệ"));
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private static String truncate(String value, int max) {
        return value == null || value.length() <= max ? value : value.substring(0, max);
    }
}
