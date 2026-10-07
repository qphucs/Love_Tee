package com.lovetee.checkout.service;

import com.lovetee.checkout.entity.InvoiceStatus;

import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Allowed invoice status changes (pure functions, unit tested):
 * pending → confirmed → processing → shipping → completed, and pending/confirmed → cancelled.
 */
public final class InvoiceStatusPolicy {

    private static final Map<InvoiceStatus, List<InvoiceStatus>> NEXT = Map.of(
            InvoiceStatus.PENDING, List.of(InvoiceStatus.CONFIRMED, InvoiceStatus.CANCELLED),
            InvoiceStatus.CONFIRMED, List.of(InvoiceStatus.PROCESSING, InvoiceStatus.CANCELLED),
            InvoiceStatus.PROCESSING, List.of(InvoiceStatus.SHIPPING),
            InvoiceStatus.SHIPPING, List.of(InvoiceStatus.COMPLETED));

    private static final Set<InvoiceStatus> CUSTOMER_CANCELLABLE = Set.of(InvoiceStatus.PENDING, InvoiceStatus.CONFIRMED);

    private InvoiceStatusPolicy() {
    }

    public static List<InvoiceStatus> nextStatuses(InvoiceStatus current) {
        return NEXT.getOrDefault(current, List.of());
    }

    public static boolean canChange(InvoiceStatus from, InvoiceStatus to) {
        return nextStatuses(from).contains(to);
    }

    public static boolean canCustomerCancel(InvoiceStatus current) {
        return CUSTOMER_CANCELLABLE.contains(current);
    }

    /** Stock leaves the warehouse when the shop confirms the invoice. */
    public static boolean deductsStock(InvoiceStatus from, InvoiceStatus to) {
        return from == InvoiceStatus.PENDING && to == InvoiceStatus.CONFIRMED;
    }

    /** Stock goes back to the warehouse when an already confirmed invoice is cancelled. */
    public static boolean restoresStock(InvoiceStatus from, InvoiceStatus to) {
        return from == InvoiceStatus.CONFIRMED && to == InvoiceStatus.CANCELLED;
    }
}
