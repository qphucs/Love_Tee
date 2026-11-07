package com.lovetee.checkout.service;

import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.entity.InvoiceDetail;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.inventory.entity.StockMovement;
import com.lovetee.inventory.service.InMemoryStock;
import com.lovetee.product.entity.ProductVariant;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** One stock for online orders and the counter: both take from it, a cancellation gives back what was taken. */
class InvoiceStockServiceTest {

    private InMemoryStock stock;
    private InvoiceStockService service;

    @BeforeEach
    void setUp() {
        stock = new InMemoryStock();
        service = new InvoiceStockService(stock.service);
    }

    /** Couple set: two shirts of the same variant + one line of another variant. */
    private static Invoice invoice() {
        Invoice invoice = Invoice.builder().invoiceId(40L).invoiceCode("INV202610070001").build();
        invoice.addDetail(line(5L, 1));
        invoice.addDetail(line(5L, 1));
        invoice.addDetail(line(6L, 2));
        return invoice;
    }

    private static InvoiceDetail line(long variantId, int quantity) {
        return InvoiceDetail.builder().variant(ProductVariant.builder().variantId(variantId).build()).quantity(quantity).build();
    }

    @Test
    void confirmedOnlineInvoiceTakesTheTotalPerVariantAndRecordsIt() {
        stock.stock(5, 10).stock(6, 3);

        service.deductForInvoice(invoice(), 9);

        assertThat(stock.quantity(5)).isEqualTo(8);
        assertThat(stock.quantity(6)).isEqualTo(1);
        assertThat(stock.movements).extracting(StockMovement::getType).containsOnly("online_sale");
        assertThat(stock.movements).extracting(StockMovement::getVariantId).containsExactly(5, 6);
        assertThat(stock.movements).allSatisfy(movement -> {
            assertThat(movement.getInvoiceId()).isEqualTo(40);
            assertThat(movement.getCreatedByAccountId()).isEqualTo(9);
        });
    }

    @Test
    void refusesWhenOneVariantDoesNotHaveEnoughStock() {
        stock.stock(5, 1).stock(6, 3);
        assertThatThrownBy(() -> service.deductForInvoice(invoice(), 9))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("Không đủ hàng");
    }

    @Test
    void posSaleAndOnlineOrdersTakeFromTheSameStock() {
        stock.stock(5, 4).stock(6, 4);
        service.deductForPosSale(invoice(), 9);
        assertThat(stock.quantity(5)).isEqualTo(2);
        assertThat(stock.quantity(6)).isEqualTo(2);

        Invoice online = Invoice.builder().invoiceId(41L).invoiceCode("INV202610070002").build();
        online.addDetail(line(5L, 2));
        service.deductForInvoice(online, 9);

        assertThat(stock.quantity(5)).isZero();
        assertThat(stock.movements).extracting(StockMovement::getType)
                .containsExactly("pos_sale", "pos_sale", "online_sale");
        assertThat(stock.ledgerTotal(5)).isEqualTo(-4);
    }

    @Test
    void cancelledInvoiceGetsBackWhatItTook() {
        stock.stock(5, 10).stock(6, 3);
        service.deductForInvoice(invoice(), 9);

        service.restoreForInvoice(invoice(), 12);

        assertThat(stock.quantity(5)).isEqualTo(10);
        assertThat(stock.quantity(6)).isEqualTo(3);
        assertThat(stock.movements).filteredOn(movement -> "cancel_restore".equals(movement.getType())).hasSize(2)
                .allSatisfy(movement -> assertThat(movement.getCreatedByAccountId()).isEqualTo(12));
    }

    @Test
    void invoiceConfirmedBeforeTheLedgerGetsItsQuantitiesBack() {
        service.restoreForInvoice(invoice(), 12);
        assertThat(stock.quantity(5)).isEqualTo(2);
        assertThat(stock.quantity(6)).isEqualTo(2);
    }
}
