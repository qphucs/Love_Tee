package com.lovetee.checkout.service;

import com.lovetee.checkout.entity.InvoiceStatus;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class InvoiceStatusPolicyTest {

    private static final Map<InvoiceStatus, List<InvoiceStatus>> EXPECTED = Map.of(
            InvoiceStatus.PENDING, List.of(InvoiceStatus.CONFIRMED, InvoiceStatus.CANCELLED),
            InvoiceStatus.CONFIRMED, List.of(InvoiceStatus.SHIPPING, InvoiceStatus.CANCELLED),
            // older rows only: no order moves to "processing" any more
            InvoiceStatus.PROCESSING, List.of(InvoiceStatus.SHIPPING, InvoiceStatus.CANCELLED),
            InvoiceStatus.SHIPPING, List.of(InvoiceStatus.COMPLETED, InvoiceStatus.CANCELLED),
            InvoiceStatus.COMPLETED, List.of(),
            InvoiceStatus.CANCELLED, List.of(),
            InvoiceStatus.REFUNDED, List.of());

    @Test
    void everyTransitionIsAllowedExactlyWhenListed() {
        for (InvoiceStatus from : InvoiceStatus.values()) {
            for (InvoiceStatus to : InvoiceStatus.values()) {
                assertThat(InvoiceStatusPolicy.canChange(from, to))
                        .as("%s -> %s", from, to)
                        .isEqualTo(EXPECTED.get(from).contains(to));
            }
        }
    }

    @Test
    void onlyTheAdminRefundsACompletedOnlineInvoice() {
        assertThat(InvoiceStatusPolicy.nextStatuses(InvoiceStatus.COMPLETED, false, false)).isEmpty();
        assertThat(InvoiceStatusPolicy.nextStatuses(InvoiceStatus.COMPLETED, false, true)).containsExactly(InvoiceStatus.REFUNDED);
        // a counter invoice is refunded through Đổi / trả, so its cash is recorded in the shift drawer
        assertThat(InvoiceStatusPolicy.nextStatuses(InvoiceStatus.COMPLETED, true, true)).isEmpty();
        assertThat(InvoiceStatusPolicy.isAdminOnly(InvoiceStatus.REFUNDED)).isTrue();
    }

    @Test
    void posInvoicesHaveNoOrderFlow() {
        for (InvoiceStatus status : InvoiceStatus.values()) {
            assertThat(InvoiceStatusPolicy.nextStatuses(status, true, false)).as("%s", status).isEmpty();
        }
    }

    @Test
    void theAdminFollowsTheWholeOnlineFlowAndStaffOnlyShipAndComplete() {
        for (InvoiceStatus status : InvoiceStatus.values()) {
            List<InvoiceStatus> expected = EXPECTED.get(status);
            assertThat(InvoiceStatusPolicy.nextStatuses(status, false, true)).as("admin %s", status)
                    .containsAll(expected);
            assertThat(InvoiceStatusPolicy.nextStatuses(status, false, false)).as("staff %s", status)
                    .containsExactlyElementsOf(expected.stream().filter(next -> next == InvoiceStatus.SHIPPING
                            || next == InvoiceStatus.COMPLETED).toList());
        }
        assertThat(InvoiceStatusPolicy.isAdminOnly(InvoiceStatus.CONFIRMED)).isTrue();
        assertThat(InvoiceStatusPolicy.isAdminOnly(InvoiceStatus.CANCELLED)).isTrue();
        assertThat(InvoiceStatusPolicy.isAdminOnly(InvoiceStatus.SHIPPING)).isFalse();
        assertThat(InvoiceStatusPolicy.needsShipment(InvoiceStatus.SHIPPING)).isTrue();
    }

    @Test
    void customerMayCancelOnlyPendingOrConfirmed() {
        for (InvoiceStatus status : InvoiceStatus.values()) {
            assertThat(InvoiceStatusPolicy.canCustomerCancel(status))
                    .as("%s", status)
                    .isEqualTo(status == InvoiceStatus.PENDING || status == InvoiceStatus.CONFIRMED);
        }
    }

    @Test
    void stockMovesOnlyOnConfirmationAndOnCancellationAfterIt() {
        assertThat(InvoiceStatusPolicy.deductsStock(InvoiceStatus.PENDING, InvoiceStatus.CONFIRMED)).isTrue();
        assertThat(InvoiceStatusPolicy.deductsStock(InvoiceStatus.CONFIRMED, InvoiceStatus.PROCESSING)).isFalse();
        assertThat(InvoiceStatusPolicy.restoresStock(InvoiceStatus.CONFIRMED, InvoiceStatus.CANCELLED)).isTrue();
        assertThat(InvoiceStatusPolicy.restoresStock(InvoiceStatus.PROCESSING, InvoiceStatus.CANCELLED)).isTrue();
        assertThat(InvoiceStatusPolicy.restoresStock(InvoiceStatus.PENDING, InvoiceStatus.CANCELLED)).isFalse();
        assertThat(InvoiceStatusPolicy.restoresStock(InvoiceStatus.COMPLETED, InvoiceStatus.REFUNDED)).isTrue();
    }

    @Test
    void aParcelThatCameBackIsACancellationAfterShippingThatRestoresTheStock() {
        assertThat(InvoiceStatusPolicy.restoresStock(InvoiceStatus.SHIPPING, InvoiceStatus.CANCELLED)).isTrue();
        assertThat(InvoiceStatusPolicy.isFailedDelivery(InvoiceStatus.SHIPPING, InvoiceStatus.CANCELLED)).isTrue();
        assertThat(InvoiceStatusPolicy.isFailedDelivery(InvoiceStatus.CONFIRMED, InvoiceStatus.CANCELLED)).isFalse();
        assertThat(InvoiceStatusPolicy.restoresStock(InvoiceStatus.SHIPPING, InvoiceStatus.COMPLETED)).isFalse();
    }

    @Test
    void cancelledAndRefundedInvoicesAreNotInEffect() {
        assertThat(InvoiceStatus.isInEffect("cancelled")).isFalse();
        assertThat(InvoiceStatus.isInEffect("refunded")).isFalse();
        assertThat(InvoiceStatus.isInEffect("pending")).isTrue();
        assertThat(InvoiceStatus.isInEffect(null)).isFalse();
    }
}
