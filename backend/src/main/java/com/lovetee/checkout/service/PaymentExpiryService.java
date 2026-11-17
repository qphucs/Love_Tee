package com.lovetee.checkout.service;

import com.lovetee.checkout.repository.InvoiceRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;

/**
 * Releases the goods held by online orders that were not paid in time: an order waiting for a bank transfer keeps its
 * goods until payment_expires_at, then it is cancelled through the one place that changes statuses
 * ({@link InvoiceStatusService}: voucher and wallet part go back, the customer is told, the history gets a row).
 * Every order is cancelled in its own transaction after its row is locked and checked again, so a transfer confirmed
 * a moment earlier wins and one failing order never blocks the others.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class PaymentExpiryService {

    private final InvoiceRepository invoiceRepository;
    private final InvoiceStatusService invoiceStatusService;
    private final TransactionTemplate transactionTemplate;
    private final Clock clock;

    /** Cancels every order whose payment time is over; returns how many were cancelled. */
    public int cancelOverdue() {
        LocalDateTime now = LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
        List<Long> due = invoiceRepository.findDuePaymentExpiry(now);
        int cancelled = 0;
        for (Long invoiceId : due) {
            try {
                Boolean done = transactionTemplate.execute(status ->
                        invoiceStatusService.cancelIfPaymentExpired(invoiceStatusService.lockInvoice(invoiceId)));
                if (Boolean.TRUE.equals(done)) {
                    cancelled++;
                }
            } catch (RuntimeException e) {
                log.error("Could not cancel the unpaid invoice {}", invoiceId, e);
            }
        }
        return cancelled;
    }
}
