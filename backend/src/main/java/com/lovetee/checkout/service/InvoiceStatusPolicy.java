package com.lovetee.checkout.service;

import com.lovetee.checkout.entity.InvoiceStatus;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Allowed invoice status changes (pure functions, unit tested).
 * Online orders: pending → confirmed → processing → shipping → completed, and pending/confirmed → cancelled
 * (staff and admin); shipping → cancelled is a failed delivery (the parcel came back; the customer cannot do it). A POS invoice is completed and paid when it is created. Refund (completed → refunded) is admin
 * only, for both channels.
 */
public final class InvoiceStatusPolicy {

    private static final Map<InvoiceStatus, List<InvoiceStatus>> ONLINE_FLOW = Map.of(
            InvoiceStatus.PENDING, List.of(InvoiceStatus.CONFIRMED, InvoiceStatus.CANCELLED),
            InvoiceStatus.CONFIRMED, List.of(InvoiceStatus.PROCESSING, InvoiceStatus.CANCELLED),
            InvoiceStatus.PROCESSING, List.of(InvoiceStatus.SHIPPING),
            InvoiceStatus.SHIPPING, List.of(InvoiceStatus.COMPLETED, InvoiceStatus.CANCELLED));

    private static final Set<InvoiceStatus> CUSTOMER_CANCELLABLE = Set.of(InvoiceStatus.PENDING, InvoiceStatus.CONFIRMED);

    private InvoiceStatusPolicy() {
    }

    /** The online order flow (what staff may do on an online invoice). */
    public static List<InvoiceStatus> nextStatuses(InvoiceStatus current) {
        return ONLINE_FLOW.getOrDefault(current, List.of());
    }

    public static boolean canChange(InvoiceStatus from, InvoiceStatus to) {
        return nextStatuses(from).contains(to);
    }

    /** Next statuses for the shop: staff follow the online flow, the admin may also refund a completed invoice. */
    public static List<InvoiceStatus> nextStatuses(InvoiceStatus current, boolean pos, boolean admin) {
        List<InvoiceStatus> next = new ArrayList<>(pos ? List.of() : nextStatuses(current));
        if (admin && current == InvoiceStatus.COMPLETED) {
            next.add(InvoiceStatus.REFUNDED);
        }
        return next;
    }

    public static boolean canChange(InvoiceStatus from, InvoiceStatus to, boolean pos, boolean admin) {
        return nextStatuses(from, pos, admin).contains(to);
    }

    /** Only the admin may refund. */
    public static boolean isAdminOnly(InvoiceStatus target) {
        return target == InvoiceStatus.REFUNDED;
    }

    /** Moving to shipping needs the carrier and the tracking code. */
    public static boolean needsShipment(InvoiceStatus target) {
        return target == InvoiceStatus.SHIPPING;
    }

    public static boolean canCustomerCancel(InvoiceStatus current) {
        return CUSTOMER_CANCELLABLE.contains(current);
    }

    /** Stock leaves the warehouse when the shop confirms an online invoice. */
    public static boolean deductsStock(InvoiceStatus from, InvoiceStatus to) {
        return from == InvoiceStatus.PENDING && to == InvoiceStatus.CONFIRMED;
    }

<<<<<<< HEAD
    /** Stock goes back when an already confirmed invoice is cancelled, or a completed invoice is refunded (goods returned). */
    public static boolean restoresStock(InvoiceStatus from, InvoiceStatus to) {
        return (from == InvoiceStatus.CONFIRMED && to == InvoiceStatus.CANCELLED)
                || (from == InvoiceStatus.COMPLETED && to == InvoiceStatus.REFUNDED);
=======
    /** Stock goes back when an invoice that took it is cancelled: before shipping, or a parcel that came back. */
    public static boolean restoresStock(InvoiceStatus from, InvoiceStatus to) {
        return to == InvoiceStatus.CANCELLED && (from == InvoiceStatus.CONFIRMED || from == InvoiceStatus.SHIPPING);
    }

    /** Failed delivery: an order that was already shipping is cancelled (the goods are back at the shop). */
    public static boolean isFailedDelivery(InvoiceStatus from, InvoiceStatus to) {
        return from == InvoiceStatus.SHIPPING && to == InvoiceStatus.CANCELLED;
>>>>>>> origin/feature/cart-checkout-invoice
    }
}
