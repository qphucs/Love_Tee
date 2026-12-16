package com.lovetee.pos.service;

import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.entity.InvoiceDetail;
import com.lovetee.checkout.repository.InvoiceHistoryRepository;
import com.lovetee.checkout.repository.InvoiceRepository;
import com.lovetee.checkout.service.InvoiceWalletPayments;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.inventory.service.InMemoryStock;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.pos.dto.PosReturnDtos.OnlineReturnRequest;
import com.lovetee.pos.dto.PosReturnDtos.ReturnLineRequest;
import com.lovetee.pos.entity.PosReturn;
import com.lovetee.pos.repository.PosReturnRepository;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.staff.StaffAccessService;
import com.lovetee.voucher.service.VoucherService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.math.BigDecimal;
import java.time.Clock;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Returns of an online order item by item: what each unit is worth, shipping, custom shirts, stock. */
class OnlineReturnServiceTest {

    private InMemoryStock stock;
    private InvoiceWalletPayments payments;
    private VoucherService vouchers;
    private OnlineReturnService service;
    private Invoice invoice;
    private final List<PosReturn> saved = new ArrayList<>();
    private final AuthenticatedUser admin = mock(AuthenticatedUser.class);

    @BeforeEach
    void setUp() {
        stock = new InMemoryStock().stock(5, 10).stock(6, 10);
        Clock clock = Clock.fixed(InMemoryStock.NOW.atZone(InMemoryStock.VN).toInstant(), InMemoryStock.VN);
        // goods 500.000 (2 x 100.000 + 1 x 300.000 custom) + print 50.000 - discount 55.000 + ship 30.000
        invoice = Invoice.builder().invoiceId(40L).invoiceCode("INV40").invoiceChannel("online").invoiceStatus("completed")
                .subtotalAmount(money(500_000)).customizationFee(money(50_000)).discountAmount(money(55_000))
                .shippingFee(money(30_000)).grandTotal(money(525_000)).completedAt(InMemoryStock.NOW.minusDays(2)).build();
        invoice.addDetail(InvoiceDetail.builder().invoiceDetailId(1L).variant(ProductVariant.builder().variantId(5L).build())
                .quantity(2).unitPrice(money(100_000)).skuSnapshot("A").productNameSnapshot("Áo thường").build());
        invoice.addDetail(InvoiceDetail.builder().invoiceDetailId(2L).variant(ProductVariant.builder().variantId(6L).build())
                .quantity(1).unitPrice(money(300_000)).customRequestId(9L).skuSnapshot("B").productNameSnapshot("Áo in").build());

        InvoiceRepository invoices = mock(InvoiceRepository.class);
        when(invoices.findForUpdate(40L)).thenReturn(Optional.of(invoice));
        PosReturnRepository returns = mock(PosReturnRepository.class);
        when(returns.findByInvoiceIdOrderByReturnIdAsc(40)).thenAnswer(call -> saved);
        when(returns.saveAndFlush(any(PosReturn.class))).thenAnswer(call -> {
            PosReturn item = call.getArgument(0);
            item.setReturnId(saved.size() + 1);
            saved.add(item);
            return item;
        });
        PosReturnService counter = mock(PosReturnService.class);
        when(counter.returnedQuantities(any())).thenAnswer(call -> {
            java.util.Map<Long, Integer> back = new java.util.HashMap<>();
            saved.forEach(item -> item.getLines().forEach(line -> back.merge(line.getInvoiceDetailId(), line.getQuantity(), Integer::sum)));
            return back;
        });
        StaffAccessService staff = mock(StaffAccessService.class);
        when(staff.memberOf(admin)).thenReturn(new StaffAccessService.StaffMember(1, "admin", 1, "Admin"));
        payments = mock(InvoiceWalletPayments.class);
        when(payments.refundReturn(any(), any(), any(), any(), any())).thenAnswer(call -> new InvoiceWalletPayments.GivenBack(
                com.lovetee.checkout.entity.InvoiceRefund.builder().refundId(1).method("wallet").build(), "hoàn tiền"));
        vouchers = mock(VoucherService.class);
        service = new OnlineReturnService(invoices, mock(InvoiceHistoryRepository.class), returns, counter, staff,
                stock.service, stock.variantRepository, vouchers, payments, mock(CustomerProfileRepository.class),
                mock(NotificationService.class),
                mock(com.lovetee.returnrequest.ReturnRequestRepository.class), clock);
    }

    private static BigDecimal money(long value) {
        return BigDecimal.valueOf(value);
    }

    private static OnlineReturnRequest request(long detailId, int quantity, boolean defective) {
        ReturnLineRequest line = new ReturnLineRequest();
        line.setInvoiceDetailId(detailId);
        line.setQuantity(quantity);
        line.setDefective(defective);
        OnlineReturnRequest request = new OnlineReturnRequest();
        request.setLines(new ArrayList<>(List.of(line)));
        request.setReason("Không vừa");
        request.setRefundMethod("wallet");
        return request;
    }

    private BigDecimal refunded(int times) {
        ArgumentCaptor<BigDecimal> amount = ArgumentCaptor.forClass(BigDecimal.class);
        verify(payments, times(times)).refundReturn(any(), amount.capture(), any(), any(), any());
        return amount.getValue();
    }

    @Test
    void aUnitIsWorthItsPriceMinusItsShareOfTheDiscountAndShippingStays() {
        service.createReturn(admin, 40L, request(1L, 1, false));

        assertThat(refunded(1)).isEqualByComparingTo("90000"); // 100.000 x 495.000 / 550.000
        assertThat(stock.quantity(5)).isEqualTo(11);
        verify(vouchers, never()).releaseVouchersOfInvoice(40);
    }

    @Test
    void theReturnsOfEverythingAddUpToWhatWasPaidAndTheVoucherComesBack() {
        service.createReturn(admin, 40L, request(1L, 2, false));
        OnlineReturnRequest custom = request(2L, 1, false);
        custom.setShopFault(true);
        custom.setRefundShipping(true);
        service.createReturn(admin, 40L, custom);

        assertThat(saved.get(0).getReturnedValue()).isEqualByComparingTo("180000");
        assertThat(saved.get(1).getReturnedValue()).isEqualByComparingTo("345000"); // 315.000 goods + 30.000 ship
        verify(vouchers).releaseVouchersOfInvoice(40);
    }

    @Test
    void aDefectiveUnitIsDisposedNotSoldAgain() {
        service.createReturn(admin, 40L, request(1L, 1, true));

        assertThat(stock.quantity(5)).isEqualTo(10);
        assertThat(stock.movements).extracting(movement -> movement.getType()).containsExactly("pos_return", "dispose");
    }

    @Test
    void aCustomShirtAndTheShippingFeeNeedTheShopToBeAtFault() {
        assertThatThrownBy(() -> service.createReturn(admin, 40L, request(2L, 1, false)))
                .isInstanceOf(ConflictException.class).hasMessageContaining("lỗi do shop");
        OnlineReturnRequest ship = request(1L, 1, false);
        ship.setRefundShipping(true);
        assertThatThrownBy(() -> service.createReturn(admin, 40L, ship)).isInstanceOf(BadRequestException.class);
        verifyNoInteractions(payments);
    }

    @Test
    void nothingComesBackTwiceOrAfterSevenDays() {
        service.createReturn(admin, 40L, request(1L, 2, false));
        assertThatThrownBy(() -> service.createReturn(admin, 40L, request(1L, 1, false))).isInstanceOf(ConflictException.class);

        invoice.setCompletedAt(InMemoryStock.NOW.minusDays(8));
        assertThatThrownBy(() -> service.createReturn(admin, 40L, request(2L, 1, false)))
                .isInstanceOf(ConflictException.class).hasMessageContaining("7 ngày");
    }
}
