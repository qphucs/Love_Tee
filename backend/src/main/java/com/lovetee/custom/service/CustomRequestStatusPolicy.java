package com.lovetee.custom.service;

import com.lovetee.checkout.entity.InvoiceStatus;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.custom.entity.CustomRequestStatus;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * State machine of a custom request (pure functions, no database access — unit tested).
 * The backend uses it both to refuse invalid changes (HTTP 409) and to compute allowedActions for the UI.
 */
public final class CustomRequestStatusPolicy {

    public enum Action {
        // customer
        EDIT, RESUBMIT, CANCEL, CREATE_INVOICE,
        // manager / admin
        START_REVIEW, APPROVE, REQUEST_REVISION, REJECT, START_PRINTING, COMPLETE
    }

    public enum Actor {
        CUSTOMER,
        /** manager or admin: may change statuses. */
        STAFF,
        /** pos_staff: read only. */
        VIEW_ONLY_STAFF
    }

    /** Invoice statuses that allow printing to start. */
    private static final Set<String> PRINTABLE_INVOICE_STATUSES = Set.of(
            InvoiceStatus.CONFIRMED.getCode(), InvoiceStatus.PROCESSING.getCode(),
            InvoiceStatus.SHIPPING.getCode(), InvoiceStatus.COMPLETED.getCode());

    /** Status reached by each action. EDIT and CREATE_INVOICE keep the status. */
    private static final Map<Action, CustomRequestStatus> TARGET = Map.of(
            Action.EDIT, CustomRequestStatus.SUBMITTED,
            Action.RESUBMIT, CustomRequestStatus.SUBMITTED,
            Action.CANCEL, CustomRequestStatus.CANCELLED,
            Action.CREATE_INVOICE, CustomRequestStatus.APPROVED,
            Action.START_REVIEW, CustomRequestStatus.REVIEWING,
            Action.APPROVE, CustomRequestStatus.APPROVED,
            Action.REQUEST_REVISION, CustomRequestStatus.REVISION_REQUIRED,
            Action.REJECT, CustomRequestStatus.REJECTED,
            Action.START_PRINTING, CustomRequestStatus.PRINTING,
            Action.COMPLETE, CustomRequestStatus.COMPLETED);

    /** Status chosen by staff in PUT /admin/custom-requests/{id}/status → action. */
    private static final Map<CustomRequestStatus, Action> STAFF_ACTION_BY_TARGET = Map.of(
            CustomRequestStatus.REVIEWING, Action.START_REVIEW,
            CustomRequestStatus.APPROVED, Action.APPROVE,
            CustomRequestStatus.REVISION_REQUIRED, Action.REQUEST_REVISION,
            CustomRequestStatus.REJECTED, Action.REJECT,
            CustomRequestStatus.PRINTING, Action.START_PRINTING,
            CustomRequestStatus.COMPLETED, Action.COMPLETE);

    /**
     * Facts the decisions depend on.
     *
     * @param invoiceStatus status of the request's current invoice, null when it has none
     */
    public record Context(CustomRequestStatus status, String invoiceStatus, LocalDateTime quoteExpiresAt,
                          LocalDateTime now) {

        public boolean hasInvoiceInEffect() {
            return invoiceStatus != null && InvoiceStatus.isInEffect(invoiceStatus);
        }

        public boolean quoteValid() {
            return quoteExpiresAt != null && quoteExpiresAt.isAfter(now);
        }

        public boolean invoiceReadyToPrint() {
            return invoiceStatus != null && PRINTABLE_INVOICE_STATUSES.contains(invoiceStatus);
        }
    }

    private CustomRequestStatusPolicy() {
    }

    public static List<Action> allowedActions(Context context, Actor actor) {
        List<Action> actions = new ArrayList<>();
        CustomRequestStatus status = context.status();
        switch (actor) {
            case CUSTOMER -> {
                switch (status) {
                    case SUBMITTED -> {
                        actions.add(Action.EDIT);
                        actions.add(Action.CANCEL);
                    }
                    case REVIEWING -> actions.add(Action.CANCEL);
                    case REVISION_REQUIRED -> {
                        actions.add(Action.RESUBMIT);
                        actions.add(Action.CANCEL);
                    }
                    case EXPIRED -> actions.add(Action.RESUBMIT);
                    case APPROVED -> {
                        if (!context.hasInvoiceInEffect()) {
                            if (context.quoteValid()) {
                                actions.add(Action.CREATE_INVOICE);
                            }
                            actions.add(Action.CANCEL);
                        }
                    }
                    default -> {
                        // rejected, printing, completed, cancelled: nothing for the customer
                    }
                }
            }
            case STAFF -> {
                switch (status) {
                    case SUBMITTED -> actions.addAll(List.of(Action.START_REVIEW, Action.APPROVE,
                            Action.REQUEST_REVISION, Action.REJECT));
                    case REVIEWING -> actions.addAll(List.of(Action.APPROVE, Action.REQUEST_REVISION, Action.REJECT));
                    case APPROVED -> {
                        if (context.hasInvoiceInEffect() && context.invoiceReadyToPrint()) {
                            actions.add(Action.START_PRINTING);
                        }
                    }
                    case PRINTING -> actions.add(Action.COMPLETE);
                    default -> {
                        // revision_required, expired: waiting for the customer; final statuses: nothing
                    }
                }
            }
            case VIEW_ONLY_STAFF -> {
                // pos_staff can only read
            }
        }
        return actions;
    }

    public static boolean isAllowed(Context context, Actor actor, Action action) {
        return allowedActions(context, actor).contains(action);
    }

    /** Throws 409 with a message the end user understands when the action is not allowed now. */
    public static void requireAllowed(Context context, Actor actor, Action action) {
        if (!isAllowed(context, actor, action)) {
            throw new ConflictException(refusalMessage(context, actor, action));
        }
    }

    public static CustomRequestStatus targetOf(Action action) {
        return TARGET.get(action);
    }

    /** Maps the status requested by staff to the action; 409 when staff cannot set that status. */
    public static Action staffActionFor(CustomRequestStatus target) {
        Action action = STAFF_ACTION_BY_TARGET.get(target);
        if (action == null) {
            throw new ConflictException("Không thể chuyển yêu cầu sang trạng thái \"" + target.getLabel() + "\"");
        }
        return action;
    }

    /** The hourly job expires approved requests whose quote ended and that have no invoice in effect. */
    public static boolean canExpire(Context context) {
        return context.status() == CustomRequestStatus.APPROVED
                && context.quoteExpiresAt() != null
                && context.quoteExpiresAt().isBefore(context.now())
                && !context.hasInvoiceInEffect();
    }

    /** Why "Bắt đầu in" is disabled on an approved request, or null when printing is possible / irrelevant. */
    public static String printingBlockedReason(Context context) {
        if (context.status() != CustomRequestStatus.APPROVED) {
            return null;
        }
        if (!context.hasInvoiceInEffect()) {
            return "Chờ khách đặt hàng";
        }
        if (!context.invoiceReadyToPrint()) {
            return "Chờ xác nhận hóa đơn";
        }
        return null;
    }

    private static String refusalMessage(Context context, Actor actor, Action action) {
        if (actor == Actor.VIEW_ONLY_STAFF) {
            return "Tài khoản của bạn chỉ được xem yêu cầu custom";
        }
        String current = "Yêu cầu đang ở trạng thái \"" + context.status().getLabel() + "\"";
        return switch (action) {
            case CREATE_INVOICE -> {
                if (context.status() != CustomRequestStatus.APPROVED) {
                    yield current + ", chưa thể đặt hàng";
                }
                if (context.hasInvoiceInEffect()) {
                    yield "Yêu cầu này đã có hóa đơn, không thể đặt hàng lần nữa";
                }
                yield "Báo giá đã hết hạn, vui lòng gửi lại yêu cầu để shop duyệt lại";
            }
            case CANCEL -> context.status() == CustomRequestStatus.APPROVED && context.hasInvoiceInEffect()
                    ? "Yêu cầu đã có hóa đơn, hãy hủy hóa đơn trước nếu muốn hủy yêu cầu"
                    : current + ", không thể hủy";
            case EDIT, RESUBMIT -> current + ", không thể chỉnh sửa";
            case START_PRINTING -> {
                String reason = printingBlockedReason(context);
                yield reason != null ? "Chưa thể bắt đầu in: " + reason.toLowerCase() : current + ", không thể bắt đầu in";
            }
            default -> current + ", không thể thực hiện thao tác này";
        };
    }
}
