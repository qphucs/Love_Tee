package com.lovetee.custom.service;

import com.lovetee.common.exception.ConflictException;
import com.lovetee.custom.entity.CustomRequestStatus;
import com.lovetee.custom.service.CustomRequestStatusPolicy.Action;
import com.lovetee.custom.service.CustomRequestStatusPolicy.Actor;
import com.lovetee.custom.service.CustomRequestStatusPolicy.Context;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import java.time.LocalDateTime;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CustomRequestStatusPolicyTest {

    private static final LocalDateTime NOW = LocalDateTime.of(2026, 10, 7, 10, 0);
    private static final LocalDateTime VALID_QUOTE = NOW.plusDays(3);
    private static final LocalDateTime EXPIRED_QUOTE = NOW.minusHours(1);

    private static Context ctx(CustomRequestStatus status) {
        return new Context(status, null, null, NOW);
    }

    private static Context approved(String invoiceStatus, LocalDateTime quoteExpiresAt) {
        return new Context(CustomRequestStatus.APPROVED, invoiceStatus, quoteExpiresAt, NOW);
    }

    @Nested
    class CustomerActions {

        @Test
        void submittedCanBeEditedOrCancelled() {
            assertThat(CustomRequestStatusPolicy.allowedActions(ctx(CustomRequestStatus.SUBMITTED), Actor.CUSTOMER))
                    .containsExactly(Action.EDIT, Action.CANCEL);
        }

        @Test
        void reviewingCanOnlyBeCancelled() {
            assertThat(CustomRequestStatusPolicy.allowedActions(ctx(CustomRequestStatus.REVIEWING), Actor.CUSTOMER))
                    .containsExactly(Action.CANCEL);
        }

        @Test
        void revisionRequiredCanBeResubmittedOrCancelled() {
            assertThat(CustomRequestStatusPolicy.allowedActions(ctx(CustomRequestStatus.REVISION_REQUIRED), Actor.CUSTOMER))
                    .containsExactly(Action.RESUBMIT, Action.CANCEL);
        }

        @Test
        void expiredCanOnlyBeResubmitted() {
            assertThat(CustomRequestStatusPolicy.allowedActions(ctx(CustomRequestStatus.EXPIRED), Actor.CUSTOMER))
                    .containsExactly(Action.RESUBMIT);
        }

        @Test
        void approvedWithValidQuoteAndNoInvoiceCanBeOrderedOrCancelled() {
            assertThat(CustomRequestStatusPolicy.allowedActions(approved(null, VALID_QUOTE), Actor.CUSTOMER))
                    .containsExactly(Action.CREATE_INVOICE, Action.CANCEL);
        }

        @Test
        void approvedWithExpiredQuoteCanOnlyBeCancelled() {
            assertThat(CustomRequestStatusPolicy.allowedActions(approved(null, EXPIRED_QUOTE), Actor.CUSTOMER))
                    .containsExactly(Action.CANCEL);
        }

        @Test
        void approvedWithInvoiceInEffectAllowsNothing() {
            for (String status : List.of("pending", "confirmed", "processing", "shipping", "completed")) {
                assertThat(CustomRequestStatusPolicy.allowedActions(approved(status, VALID_QUOTE), Actor.CUSTOMER))
                        .as("invoice %s", status).isEmpty();
            }
        }

        @Test
        void cancelledOrRefundedInvoiceDoesNotCountSoTheCustomerCanOrderAgain() {
            for (String status : List.of("cancelled", "refunded")) {
                assertThat(CustomRequestStatusPolicy.allowedActions(approved(status, VALID_QUOTE), Actor.CUSTOMER))
                        .as("invoice %s", status).containsExactly(Action.CREATE_INVOICE, Action.CANCEL);
            }
        }

        @ParameterizedTest
        @EnumSource(value = CustomRequestStatus.class, names = {"REJECTED", "PRINTING", "COMPLETED", "CANCELLED"})
        void finalAndPrintingStatusesAllowNothing(CustomRequestStatus status) {
            assertThat(CustomRequestStatusPolicy.allowedActions(ctx(status), Actor.CUSTOMER)).isEmpty();
        }
    }

    @Nested
    class StaffActions {

        @Test
        void submittedCanBeReviewedApprovedSentBackOrRejected() {
            assertThat(CustomRequestStatusPolicy.allowedActions(ctx(CustomRequestStatus.SUBMITTED), Actor.STAFF))
                    .containsExactly(Action.START_REVIEW, Action.APPROVE, Action.REQUEST_REVISION, Action.REJECT);
        }

        @Test
        void reviewingCannotBeReviewedAgain() {
            assertThat(CustomRequestStatusPolicy.allowedActions(ctx(CustomRequestStatus.REVIEWING), Actor.STAFF))
                    .containsExactly(Action.APPROVE, Action.REQUEST_REVISION, Action.REJECT);
        }

        @Test
        void printingNeedsAConfirmedInvoice() {
            assertThat(CustomRequestStatusPolicy.allowedActions(approved(null, VALID_QUOTE), Actor.STAFF)).isEmpty();
            assertThat(CustomRequestStatusPolicy.allowedActions(approved("pending", VALID_QUOTE), Actor.STAFF)).isEmpty();
            assertThat(CustomRequestStatusPolicy.allowedActions(approved("cancelled", VALID_QUOTE), Actor.STAFF)).isEmpty();
            for (String status : List.of("confirmed", "processing", "shipping", "completed")) {
                assertThat(CustomRequestStatusPolicy.allowedActions(approved(status, EXPIRED_QUOTE), Actor.STAFF))
                        .as("invoice %s", status).containsExactly(Action.START_PRINTING);
            }
        }

        @Test
        void printingCanBeCompleted() {
            assertThat(CustomRequestStatusPolicy.allowedActions(ctx(CustomRequestStatus.PRINTING), Actor.STAFF))
                    .containsExactly(Action.COMPLETE);
        }

        @ParameterizedTest
        @EnumSource(value = CustomRequestStatus.class,
                names = {"REVISION_REQUIRED", "EXPIRED", "REJECTED", "COMPLETED", "CANCELLED"})
        void waitingForCustomerOrFinalAllowsNothing(CustomRequestStatus status) {
            assertThat(CustomRequestStatusPolicy.allowedActions(ctx(status), Actor.STAFF)).isEmpty();
        }

        @ParameterizedTest
        @EnumSource(CustomRequestStatus.class)
        void posStaffCanOnlyRead(CustomRequestStatus status) {
            assertThat(CustomRequestStatusPolicy.allowedActions(ctx(status), Actor.VIEW_ONLY_STAFF)).isEmpty();
            assertThat(CustomRequestStatusPolicy.allowedActions(approved("confirmed", VALID_QUOTE), Actor.VIEW_ONLY_STAFF)).isEmpty();
        }
    }

    @Nested
    class Transitions {

        /** Every (status, actor, action) combination: allowed exactly when listed in allowedActions. */
        @Test
        void requireAllowedMatchesAllowedActionsForEveryCombination() {
            for (CustomRequestStatus status : CustomRequestStatus.values()) {
                for (Actor actor : Actor.values()) {
                    Context context = new Context(status, null, VALID_QUOTE, NOW);
                    Set<Action> allowed = EnumSet.noneOf(Action.class);
                    allowed.addAll(CustomRequestStatusPolicy.allowedActions(context, actor));
                    for (Action action : Action.values()) {
                        if (allowed.contains(action)) {
                            CustomRequestStatusPolicy.requireAllowed(context, actor, action);
                        } else {
                            assertThatThrownBy(() -> CustomRequestStatusPolicy.requireAllowed(context, actor, action))
                                    .as("%s %s %s", status, actor, action)
                                    .isInstanceOf(ConflictException.class);
                        }
                    }
                }
            }
        }

        @Test
        void finalStatusesHaveNoWayOut() {
            for (CustomRequestStatus status : CustomRequestStatus.FINAL) {
                for (Actor actor : Actor.values()) {
                    assertThat(CustomRequestStatusPolicy.allowedActions(new Context(status, null, VALID_QUOTE, NOW), actor))
                            .as("%s %s", status, actor).isEmpty();
                }
            }
        }

        @Test
        void staffTargetsMapToActions() {
            assertThat(CustomRequestStatusPolicy.staffActionFor(CustomRequestStatus.REVIEWING)).isEqualTo(Action.START_REVIEW);
            assertThat(CustomRequestStatusPolicy.staffActionFor(CustomRequestStatus.APPROVED)).isEqualTo(Action.APPROVE);
            assertThat(CustomRequestStatusPolicy.staffActionFor(CustomRequestStatus.REVISION_REQUIRED)).isEqualTo(Action.REQUEST_REVISION);
            assertThat(CustomRequestStatusPolicy.staffActionFor(CustomRequestStatus.REJECTED)).isEqualTo(Action.REJECT);
            assertThat(CustomRequestStatusPolicy.staffActionFor(CustomRequestStatus.PRINTING)).isEqualTo(Action.START_PRINTING);
            assertThat(CustomRequestStatusPolicy.staffActionFor(CustomRequestStatus.COMPLETED)).isEqualTo(Action.COMPLETE);
            for (CustomRequestStatus status : List.of(CustomRequestStatus.SUBMITTED, CustomRequestStatus.CANCELLED, CustomRequestStatus.EXPIRED)) {
                assertThatThrownBy(() -> CustomRequestStatusPolicy.staffActionFor(status)).isInstanceOf(ConflictException.class);
            }
        }

        @Test
        void targetsOfActions() {
            assertThat(CustomRequestStatusPolicy.targetOf(Action.RESUBMIT)).isEqualTo(CustomRequestStatus.SUBMITTED);
            assertThat(CustomRequestStatusPolicy.targetOf(Action.CANCEL)).isEqualTo(CustomRequestStatus.CANCELLED);
            assertThat(CustomRequestStatusPolicy.targetOf(Action.CREATE_INVOICE)).isEqualTo(CustomRequestStatus.APPROVED);
        }

        @Test
        void orderingTwiceIsRefusedWithAClearMessage() {
            assertThatThrownBy(() -> CustomRequestStatusPolicy.requireAllowed(approved("pending", VALID_QUOTE),
                    Actor.CUSTOMER, Action.CREATE_INVOICE))
                    .isInstanceOf(ConflictException.class)
                    .hasMessageContaining("đã có hóa đơn");
            assertThatThrownBy(() -> CustomRequestStatusPolicy.requireAllowed(approved(null, EXPIRED_QUOTE),
                    Actor.CUSTOMER, Action.CREATE_INVOICE))
                    .isInstanceOf(ConflictException.class)
                    .hasMessageContaining("hết hạn");
        }
    }

    @Nested
    class Expiry {

        @Test
        void expiresOnlyApprovedRequestsWithEndedQuoteAndNoInvoiceInEffect() {
            assertThat(CustomRequestStatusPolicy.canExpire(approved(null, EXPIRED_QUOTE))).isTrue();
            assertThat(CustomRequestStatusPolicy.canExpire(approved("cancelled", EXPIRED_QUOTE))).isTrue();
            assertThat(CustomRequestStatusPolicy.canExpire(approved("pending", EXPIRED_QUOTE))).isFalse();
            assertThat(CustomRequestStatusPolicy.canExpire(approved(null, VALID_QUOTE))).isFalse();
            assertThat(CustomRequestStatusPolicy.canExpire(new Context(CustomRequestStatus.SUBMITTED, null, EXPIRED_QUOTE, NOW))).isFalse();
        }

        @Test
        void printingBlockedReasonExplainsWhatIsMissing() {
            assertThat(CustomRequestStatusPolicy.printingBlockedReason(approved(null, VALID_QUOTE))).isEqualTo("Chờ khách đặt hàng");
            assertThat(CustomRequestStatusPolicy.printingBlockedReason(approved("pending", VALID_QUOTE))).isEqualTo("Chờ xác nhận hóa đơn");
            assertThat(CustomRequestStatusPolicy.printingBlockedReason(approved("confirmed", VALID_QUOTE))).isNull();
            assertThat(CustomRequestStatusPolicy.printingBlockedReason(ctx(CustomRequestStatus.SUBMITTED))).isNull();
        }
    }
}
