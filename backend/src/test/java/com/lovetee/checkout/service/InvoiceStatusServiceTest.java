package com.lovetee.checkout.service;

import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.entity.InvoiceHistory;
import com.lovetee.checkout.entity.PaymentTransaction;
import com.lovetee.checkout.repository.InvoiceHistoryRepository;
import com.lovetee.checkout.repository.InvoiceRepository;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ForbiddenException;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.inventory.service.InMemoryStock;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.checkout.entity.InvoiceDetail;
import com.lovetee.store.Store;
import com.lovetee.store.StoreRepository;
import com.lovetee.voucher.service.VoucherService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.math.BigDecimal;
import java.time.Clock;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Shop status changes: cancel restores stock and vouchers, shipping needs a tracking code, only the admin refunds. */
class InvoiceStatusServiceTest {

    private static final int WAREHOUSE = 2;
    private InMemoryStock stock;
    private InvoiceHistoryRepository historyRepository;
    private VoucherService voucherService;
    private InvoiceStatusService service;

    @BeforeEach
    void setUp() {
        stock = new InMemoryStock().stock(WAREHOUSE, 5, 10);
        StoreRepository storeRepository = mock(StoreRepository.class);
        when(storeRepository.findFirstByIsWarehouseTrueAndIsActiveTrueOrderByStoreIdAsc())
                .thenReturn(Optional.of(Store.builder().storeId(WAREHOUSE).storeCode("WH").storeName("Kho").build()));
        historyRepository = mock(InvoiceHistoryRepository.class);
        voucherService = mock(VoucherService.class);
        InvoiceRepository invoiceRepository = mock(InvoiceRepository.class);
        when(invoiceRepository.save(any(Invoice.class))).thenAnswer(call -> call.getArgument(0));
        service = new InvoiceStatusService(invoiceRepository, historyRepository,
                new InvoiceStockService(storeRepository, stock.service), mock(CustomerProfileRepository.class),
                mock(NotificationService.class), voucherService,
                Clock.fixed(InMemoryStock.NOW.atZone(InMemoryStock.VN).toInstant(), InMemoryStock.VN));
    }

    private static Invoice online(String status) {
        Invoice invoice = Invoice.builder().invoiceId(40L).invoiceCode("INV40").invoiceChannel("online").invoiceStatus(status)
                .grandTotal(BigDecimal.valueOf(500_000)).build();
        invoice.addDetail(InvoiceDetail.builder().variant(ProductVariant.builder().variantId(5L).build()).quantity(2).build());
        return invoice;
    }

    private static InvoiceStatusService.ShopChange change(String target, String note) {
        return new InvoiceStatusService.ShopChange(target, note, null, null);
    }

    @Test
    void cancellingAConfirmedOrderRestoresTheStockAndGivesTheVoucherBack() {
        Invoice invoice = online("pending");
        service.changeStatusByShop(invoice, change("confirmed", null), 9, false);
        assertThat(stock.quantity(WAREHOUSE, 5)).isEqualTo(8);

        service.changeStatusByShop(invoice, change("cancelled", "Khách đổi ý"), 9, false);

        assertThat(invoice.getInvoiceStatus()).isEqualTo("cancelled");
        assertThat(stock.quantity(WAREHOUSE, 5)).isEqualTo(10);
        assertThat(stock.movements).extracting(movement -> movement.getType()).containsExactly("online_sale", "cancel_restore");
        verify(voucherService).releaseVouchersOfInvoice(40);
        ArgumentCaptor<InvoiceHistory> history = ArgumentCaptor.forClass(InvoiceHistory.class);
        verify(historyRepository, times(2)).save(history.capture());
        assertThat(history.getAllValues().get(1).getStatusTo()).isEqualTo("cancelled");
        assertThat(history.getAllValues().get(1).getUpdatedByAccountId()).isEqualTo(9);
        assertThat(history.getAllValues().get(1).getNote()).isEqualTo("Khách đổi ý");
    }

    @Test
    void cancellingNeedsAReason() {
        assertThatThrownBy(() -> service.changeStatusByShop(online("pending"), change("cancelled", " "), 9, false))
                .isInstanceOf(BadRequestException.class);
    }

    @Test
    void shippingNeedsTheCarrierAndTheTrackingCode() {
        Invoice invoice = online("processing");
        assertThatThrownBy(() -> service.changeStatusByShop(invoice, change("shipping", null), 9, false))
                .isInstanceOf(BadRequestException.class);

        service.changeStatusByShop(invoice, new InvoiceStatusService.ShopChange("shipping", null, "GHN", "GHN123"), 9, false);
        assertThat(invoice.getCarrierName()).isEqualTo("GHN");
        assertThat(invoice.getTrackingCode()).isEqualTo("GHN123");
        assertThat(invoice.getShippingStatus()).isEqualTo("shipping");
    }

    @Test
    void stepsCannotBeSkipped() {
        assertThatThrownBy(() -> service.changeStatusByShop(online("pending"), change("completed", null), 9, false))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    void onlyTheAdminRefunds() {
        Invoice invoice = online("completed");
        invoice.addTransaction(PaymentTransaction.builder().paymentMethod("cod").amount(BigDecimal.valueOf(500_000)).status("success").build());

        assertThatThrownBy(() -> service.changeStatusByShop(invoice, change("refunded", "Hàng lỗi"), 9, false))
                .isInstanceOf(ForbiddenException.class);

        service.changeStatusByShop(invoice, change("refunded", "Hàng lỗi"), 1, true);
        assertThat(invoice.getInvoiceStatus()).isEqualTo("refunded");
        assertThat(invoice.getPaymentStatus()).isEqualTo("refunded");
        assertThat(invoice.getTransactions().get(0).getStatus()).isEqualTo("refunded");
    }

    @Test
    void staffCannotChangeAPosInvoice() {
        Invoice pos = online("completed");
        pos.setInvoiceChannel("pos");
        assertThatThrownBy(() -> service.changeStatusByShop(pos, change("cancelled", "x"), 9, false))
                .isInstanceOf(ConflictException.class);
    }
}
