package com.lovetee.checkout.service;

import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.entity.InvoiceHistory;
import com.lovetee.checkout.entity.InvoiceStatus;
import com.lovetee.checkout.entity.PaymentTransaction;
import com.lovetee.checkout.repository.InvoiceHistoryRepository;
import com.lovetee.checkout.repository.InvoiceRepository;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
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
import java.time.LocalDateTime;
import java.util.Objects;

/**
 * Single place where invoice statuses change (admin and customer cancellation).
 * Every change: lock the invoice row, check the transition, move stock / settle COD when needed,
 * update the invoice, write invoice_histories and notify the customer — all in one transaction.
 * Cancelling an invoice of a custom request does not touch the request: it stays approved so the
 * customer can order again while the quote is valid.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class InvoiceStatusService {

    private static final int NOTE_MAX = 1000;

    private final InvoiceRepository invoiceRepository;
    private final InvoiceHistoryRepository historyRepository;
    private final InvoiceStockService stockService;
    private final CustomerProfileRepository customerProfileRepository;
    private final NotificationService notificationService;
    private final VoucherService voucherService;

    /** Status change by pos_staff / manager / admin (PUT /admin/invoices/{id}/status). */
    public Invoice changeStatusByStaff(Long invoiceId, String targetCode, String note, Integer actorAccountId) {
        InvoiceStatus target = InvoiceStatus.fromCode(targetCode)
                .orElseThrow(() -> new BadRequestException("Trạng thái hóa đơn không hợp lệ: " + targetCode));
        Invoice invoice = invoiceRepository.findForUpdate(invoiceId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy hóa đơn #" + invoiceId));
        return applyChange(invoice, target, note, actorAccountId);
    }

    /** Customer cancels an own invoice (PUT /me/invoices/{id}/cancel); only pending or confirmed. */
    public Invoice cancelByCustomer(Long customerId, Long invoiceId, String reason, Integer actorAccountId) {
        Invoice invoice = invoiceRepository.findForUpdate(invoiceId)
                .filter(found -> Objects.equals(found.getCustomerId(), customerId))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn hàng #" + invoiceId));
        InvoiceStatus current = currentStatus(invoice);
        if (!InvoiceStatusPolicy.canCustomerCancel(current)) {
            throw new ConflictException("Đơn hàng đang ở trạng thái \"" + current.getLabel() + "\", không thể hủy");
        }
        String note = isBlank(reason) ? null : "Khách hủy: " + reason.trim();
        return applyChange(invoice, InvoiceStatus.CANCELLED, note, actorAccountId);
    }

    /** First history row of a new invoice: NULL → pending. */
    public void recordCreation(Invoice invoice, Integer actorAccountId, String note) {
        historyRepository.save(InvoiceHistory.builder()
                .invoiceId(invoice.getInvoiceId())
                .statusFrom(null)
                .statusTo(invoice.getInvoiceStatus())
                .updatedByAccountId(actorAccountId)
                .note(truncate(note))
                .build());
    }

    private Invoice applyChange(Invoice invoice, InvoiceStatus target, String note, Integer actorAccountId) {
        InvoiceStatus current = currentStatus(invoice);
        if (!InvoiceStatusPolicy.canChange(current, target)) {
            throw new ConflictException(String.format("Không thể chuyển hóa đơn từ \"%s\" sang \"%s\"",
                    current.getLabel(), target.getLabel()));
        }
        if (target == InvoiceStatus.CANCELLED && isBlank(note)) {
            throw new BadRequestException("Vui lòng nhập lý do hủy hóa đơn");
        }

        if (InvoiceStatusPolicy.deductsStock(current, target)) {
            stockService.deductForInvoice(invoice);
        } else if (InvoiceStatusPolicy.restoresStock(current, target)) {
            stockService.restoreForInvoice(invoice);
        }
        if (target == InvoiceStatus.COMPLETED) {
            settleCashOnDelivery(invoice);
        }
        if (target == InvoiceStatus.CANCELLED) {
            // vouchers of a cancelled invoice go back to their owners (or are freed for public codes)
            voucherService.releaseVouchersOfInvoice(invoice.getInvoiceId().intValue());
        }

        invoice.setInvoiceStatus(target.getCode());
        invoice.setUpdatedAt(LocalDateTime.now());
        invoiceRepository.save(invoice);

        historyRepository.save(InvoiceHistory.builder()
                .invoiceId(invoice.getInvoiceId())
                .statusFrom(current.getCode())
                .statusTo(target.getCode())
                .updatedByAccountId(actorAccountId)
                .note(truncate(isBlank(note) ? null : note.trim()))
                .build());

        notifyCustomer(invoice, target, note);
        log.info("Invoice {} status {} -> {} by account {}", invoice.getInvoiceCode(), current.getCode(),
                target.getCode(), actorAccountId);
        return invoice;
    }

    /** COD is collected on delivery: pending COD transactions become successful and the invoice is paid. */
    private void settleCashOnDelivery(Invoice invoice) {
        LocalDateTime now = LocalDateTime.now();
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
                        target == InvoiceStatus.CANCELLED && !isBlank(note) ? note.trim() : null,
                        NotificationRefType.INVOICE,
                        invoice.getInvoiceId()));
    }

    private static InvoiceStatus currentStatus(Invoice invoice) {
        return InvoiceStatus.fromCode(invoice.getInvoiceStatus())
                .orElseThrow(() -> new ConflictException("Trạng thái hiện tại của hóa đơn không hợp lệ"));
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private static String truncate(String value) {
        return value == null || value.length() <= NOTE_MAX ? value : value.substring(0, NOTE_MAX);
    }
}
