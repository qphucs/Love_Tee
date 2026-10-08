package com.lovetee.checkout.service;

import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.entity.InvoiceDetail;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.inventory.entity.StockMovement;
import com.lovetee.inventory.service.InMemoryStock;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.store.Store;
import com.lovetee.store.StoreRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class InvoiceStockServiceTest {

    private static final int WAREHOUSE = 2;
    private StoreRepository storeRepository;
    private InMemoryStock stock;
    private InvoiceStockService service;

    @BeforeEach
    void setUp() {
        storeRepository = mock(StoreRepository.class);
        stock = new InMemoryStock();
        service = new InvoiceStockService(storeRepository, stock.service);
        when(storeRepository.findFirstByIsWarehouseTrueAndIsActiveTrueOrderByStoreIdAsc()).thenReturn(Optional.of(
                Store.builder().storeId(WAREHOUSE).storeCode("WH-HN-01").storeName("Kho Trung Tâm").isWarehouse(true).build()));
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
    void confirmedOnlineInvoiceTakesTheTotalPerVariantFromTheWarehouseAndRecordsIt() {
        stock.stock(WAREHOUSE, 5, 10).stock(WAREHOUSE, 6, 3);

        service.deductForInvoice(invoice(), 9);

        assertThat(stock.quantity(WAREHOUSE, 5)).isEqualTo(8);
        assertThat(stock.quantity(WAREHOUSE, 6)).isEqualTo(1);
        assertThat(stock.movements).extracting(StockMovement::getType).containsOnly("online_sale");
        assertThat(stock.movements).extracting(StockMovement::getVariantId).containsExactly(5, 6);
        assertThat(stock.movements).allSatisfy(movement -> {
            assertThat(movement.getInvoiceId()).isEqualTo(40);
            assertThat(movement.getCreatedByAccountId()).isEqualTo(9);
        });
    }

    @Test
    void refusesWhenOneVariantDoesNotHaveEnoughStock() {
        stock.stock(WAREHOUSE, 5, 1).stock(WAREHOUSE, 6, 3);
        assertThatThrownBy(() -> service.deductForInvoice(invoice(), 9))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("Không đủ hàng");
    }

    @Test
    void posSaleTakesTheStockOfTheCounterStore() {
        stock.stock(1, 5, 4).stock(1, 6, 2);
        service.deductForPosSale(invoice(), 1, 9);
        assertThat(stock.quantity(1, 5)).isEqualTo(2);
        assertThat(stock.quantity(1, 6)).isZero();
        assertThat(stock.movements).extracting(StockMovement::getType).containsOnly("pos_sale");
    }

    @Test
    void cancelledInvoiceGetsBackWhatItTook() {
        stock.stock(WAREHOUSE, 5, 10).stock(WAREHOUSE, 6, 3);
        service.deductForInvoice(invoice(), 9);

        service.restoreForInvoice(invoice(), 12);

        assertThat(stock.quantity(WAREHOUSE, 5)).isEqualTo(10);
        assertThat(stock.quantity(WAREHOUSE, 6)).isEqualTo(3);
        assertThat(stock.movements).filteredOn(movement -> "cancel_restore".equals(movement.getType())).hasSize(2)
                .allSatisfy(movement -> assertThat(movement.getCreatedByAccountId()).isEqualTo(12));
    }

    @Test
    void invoiceConfirmedBeforeTheLedgerGoesBackToTheWarehouse() {
        service.restoreForInvoice(invoice(), 12);
        assertThat(stock.quantity(WAREHOUSE, 5)).isEqualTo(2);
        assertThat(stock.quantity(WAREHOUSE, 6)).isEqualTo(2);
    }

    @Test
    void refusesWhenThereIsNoActiveWarehouse() {
        when(storeRepository.findFirstByIsWarehouseTrueAndIsActiveTrueOrderByStoreIdAsc()).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.deductForInvoice(invoice(), 9)).isInstanceOf(ConflictException.class);
    }
}
