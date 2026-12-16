package com.lovetee.checkout.service;

import com.lovetee.checkout.entity.InvoiceStatus;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Allowed invoice status changes (pure functions, unit tested).
 * Online orders: pending → confirmed (the staff took the shirts from the counter; the stock is taken then) → shipping
 * (packed and handed to the carrier) → completed, and pending / confirmed → cancelled; shipping → cancelled is a failed
 * delivery (the parcel came back; the customer cannot do it). Only the admin confirms and cancels an online order; staff
 * move it to shipping and completed. "processing" is no longer used: older rows in it go on like confirmed ones.
 * A POS invoice is completed and paid when it is created. Refund (completed → refunded) is admin only, for both channels.
 */
public final class InvoiceStatusPolicy {

    private static final Map<InvoiceStatus, List<InvoiceStatus>> ONLINE_FLOW = Map.of(
            InvoiceStatus.PENDING, List.of(InvoiceStatus.CONFIRMED, InvoiceStatus.CANCELLED),
            InvoiceStatus.CONFIRMED, List.of(InvoiceStatus.SHIPPING, InvoiceStatus.CANCELLED),
            InvoiceStatus.PROCESSING, List.of(InvoiceStatus.SHIPPING, InvoiceStatus.CANCELLED),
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

    /**
     * Next statuses for the shop: the admin follows the whole online flow; staff only
     * get the steps that are not admin only (shipping, completed).
     */
    public static List<InvoiceStatus> nextStatuses(InvoiceStatus current, boolean pos, boolean admin) {
        List<InvoiceStatus> next = new ArrayList<>(pos ? List.of() : nextStatuses(current));
        if (!admin) {
            next.removeIf(InvoiceStatusPolicy::isAdminOnly);
        }
        // no whole refund here any more: goods come back item by item ("Trả hàng" of an online order, "Đổi / trả" at
        // the counter), each line chosen as back to stock or defective, the money to the wallet or the bank
        return next;
    }

    public static boolean canChange(InvoiceStatus from, InvoiceStatus to, boolean pos, boolean admin) {
        return nextStatuses(from, pos, admin).contains(to);
    }

    /** Only the admin confirms (takes the stock), cancels and refunds. */
    public static boolean isAdminOnly(InvoiceStatus target) {
        return target == InvoiceStatus.CONFIRMED || target == InvoiceStatus.CANCELLED || target == InvoiceStatus.REFUNDED;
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

    /**
     * Stock goes back when an invoice that took it is cancelled (before shipping, or a parcel that came back after a
     * failed delivery). Goods returned after delivery go back line by line (PosReturnService, OnlineReturnService).
     */
    public static boolean restoresStock(InvoiceStatus from, InvoiceStatus to) {
        return to == InvoiceStatus.CANCELLED
                && (from == InvoiceStatus.CONFIRMED || from == InvoiceStatus.PROCESSING || from == InvoiceStatus.SHIPPING);
    }

    /** Failed delivery: an order that was already shipping is cancelled (the goods are back at the shop). */
    public static boolean isFailedDelivery(InvoiceStatus from, InvoiceStatus to) {
        return from == InvoiceStatus.SHIPPING && to == InvoiceStatus.CANCELLED;
    }
}
