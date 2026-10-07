package com.lovetee.checkout.service;

import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.entity.InvoiceDetail;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.store.Store;
import com.lovetee.store.StoreInventory;
import com.lovetee.store.StoreInventoryRepository;
import com.lovetee.store.StoreRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class InvoiceStockServiceTest {

    private StoreRepository storeRepository;
    private StoreInventoryRepository inventoryRepository;
    private InvoiceStockService service;
    private final Store warehouse = Store.builder().storeId(2).storeCode("WH-HN-01").storeName("Kho Trung Tâm").isWarehouse(true).build();

    @BeforeEach
    void setUp() {
        storeRepository = mock(StoreRepository.class);
        inventoryRepository = mock(StoreInventoryRepository.class);
        service = new InvoiceStockService(storeRepository, inventoryRepository);
        when(storeRepository.findFirstByIsWarehouseTrueAndIsActiveTrueOrderByStoreIdAsc()).thenReturn(Optional.of(warehouse));
    }

    /** Couple set: two shirts of the same variant + one of another variant. */
    private static Invoice invoice() {
        Invoice invoice = Invoice.builder().invoiceCode("INV202610070001").build();
        invoice.addDetail(line(5L, 1));
        invoice.addDetail(line(5L, 1));
        invoice.addDetail(line(6L, 2));
        return invoice;
    }

    private static InvoiceDetail line(long variantId, int quantity) {
        return InvoiceDetail.builder().variant(ProductVariant.builder().variantId(variantId).build()).quantity(quantity).build();
    }

    private StoreInventory stock(int variantId, int quantity) {
        StoreInventory inventory = StoreInventory.builder().storeId(2).variantId(variantId).stockQuantity(quantity).build();
        when(inventoryRepository.findForUpdate(2, variantId)).thenReturn(Optional.of(inventory));
        return inventory;
    }

    @Test
    void deductsTheTotalQuantityPerVariantFromTheWarehouse() {
        StoreInventory variant5 = stock(5, 10);
        StoreInventory variant6 = stock(6, 3);

        service.deductForInvoice(invoice());

        assertThat(variant5.getStockQuantity()).isEqualTo(8);
        assertThat(variant6.getStockQuantity()).isEqualTo(1);
        verify(inventoryRepository, times(2)).save(any());
    }

    @Test
    void refusesWhenOneVariantDoesNotHaveEnoughStock() {
        stock(5, 1);
        stock(6, 3);
        assertThatThrownBy(() -> service.deductForInvoice(invoice()))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("không đủ hàng");
    }

    @Test
    void refusesWhenTheVariantHasNoInventoryRow() {
        when(inventoryRepository.findForUpdate(any(), any())).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.deductForInvoice(invoice())).isInstanceOf(ConflictException.class);
    }

    @Test
    void restoresStockAndCreatesMissingRows() {
        StoreInventory variant5 = stock(5, 0);
        when(inventoryRepository.findForUpdate(2, 6)).thenReturn(Optional.empty());

        service.restoreForInvoice(invoice());

        assertThat(variant5.getStockQuantity()).isEqualTo(2);
        ArgumentCaptor<StoreInventory> saved = ArgumentCaptor.forClass(StoreInventory.class);
        verify(inventoryRepository, times(2)).save(saved.capture());
        assertThat(saved.getAllValues()).anySatisfy(row -> {
            assertThat(row.getVariantId()).isEqualTo(6);
            assertThat(row.getStockQuantity()).isEqualTo(2);
            assertThat(row.getStoreId()).isEqualTo(2);
        });
    }

    @Test
    void refusesWhenThereIsNoActiveWarehouse() {
        when(storeRepository.findFirstByIsWarehouseTrueAndIsActiveTrueOrderByStoreIdAsc()).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.deductForInvoice(invoice())).isInstanceOf(ConflictException.class);
    }
}
