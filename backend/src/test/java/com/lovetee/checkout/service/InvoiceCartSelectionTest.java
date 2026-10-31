package com.lovetee.checkout.service;

import com.lovetee.account.service.AccountDirectory;
import com.lovetee.cart.entity.CartItem;
import com.lovetee.cart.repository.CartItemRepository;
import com.lovetee.cart.service.CartService;
import com.lovetee.checkout.dto.CreateInvoiceRequest;
import com.lovetee.checkout.dto.CreateInvoiceResponse;
import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.repository.InvoiceHistoryRepository;
import com.lovetee.checkout.repository.InvoiceRepository;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.inventory.service.InventoryService;
import com.lovetee.myaccount.service.MyAddressService;
import com.lovetee.product.entity.ProductBundle;
import com.lovetee.voucher.service.VoucherService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.*;

/** An order is made from the ticked cart lines only; those lines leave the cart and the others stay in it. */
class InvoiceCartSelectionTest {

    private static final long CUSTOMER = 7L;

    private final CartItemRepository cartItemRepository = mock(CartItemRepository.class);
    private final CartService cartService = mock(CartService.class);
    private final InvoiceRepository invoiceRepository = mock(InvoiceRepository.class);
    private final ShippingFeePolicy shippingFeePolicy = mock(ShippingFeePolicy.class);
    private final CheckoutService checkoutService = mock(CheckoutService.class);
    private final InvoiceCodeGenerator codeGenerator = mock(InvoiceCodeGenerator.class);
    private InvoiceService service;
    private CartItem first;
    private CartItem second;

    @BeforeEach
    void setUp() {
        service = new InvoiceService(invoiceRepository, mock(InvoiceHistoryRepository.class), cartItemRepository, cartService,
                checkoutService, mock(VoucherService.class), codeGenerator, shippingFeePolicy,
                mock(InvoiceStatusService.class), mock(AccountDirectory.class), mock(InventoryService.class),
                mock(MyAddressService.class), mock(InvoiceWalletPayments.class));

        ProductBundle bundle = ProductBundle.builder().bundleId(1L).bundleName("Set đôi").bundlePrice(new BigDecimal("250000")).build();
        first = CartItem.builder().cartItemId(10L).customerId(CUSTOMER).bundle(bundle).quantity(2).build();
        second = CartItem.builder().cartItemId(11L).customerId(CUSTOMER).bundle(bundle).quantity(1).build();

        when(codeGenerator.nextCode()).thenReturn("INV000001");
        when(shippingFeePolicy.calculate(any())).thenReturn(BigDecimal.ZERO);
        when(checkoutService.applyVouchers(anyLong(), any(), any(), any(), anyBoolean())).thenReturn(List.of());
        when(checkoutService.shippingQuote(any(), any(), any(), any())).thenReturn(new ShippingFeePolicy.ShippingQuote(
                BigDecimal.ZERO, ShippingFeePolicy.Zone.SAME_REGION, 300, true));
        when(invoiceRepository.save(any(Invoice.class))).thenAnswer(call -> {
            Invoice invoice = call.getArgument(0);
            invoice.setInvoiceId(5L);
            return invoice;
        });
    }

    private static CreateInvoiceRequest request(List<Long> cartItemIds) {
        return CreateInvoiceRequest.builder()
                .recipientName("An").receiverPhone("0901234567").receiverFullAddress("12 Nguyễn Huệ, TP.HCM")
                .paymentMethod("cod").cartItemIds(cartItemIds).build();
    }

    @Test
    @SuppressWarnings("unchecked")
    void onlyTheTickedLinesAreOrderedAndRemovedFromTheCart() {
        when(cartService.selectItems(CUSTOMER, List.of(11L))).thenReturn(List.of(second));

        CreateInvoiceResponse response = service.createInvoice(CUSTOMER, request(List.of(11L)));

        assertThat(response.getGrandTotal()).isEqualByComparingTo("250000"); // the ticked line only, not 2 x 250000 more
        ArgumentCaptor<Iterable<CartItem>> removed = ArgumentCaptor.forClass(Iterable.class);
        verify(cartItemRepository).deleteAll(removed.capture());
        assertThat(removed.getValue()).containsExactly(second);
        verify(cartItemRepository, never()).deleteByCustomerId(anyLong());
    }

    @Test
    @SuppressWarnings("unchecked")
    void noSelectionOrdersTheWholeCart() {
        when(cartService.selectItems(CUSTOMER, null)).thenReturn(List.of(first, second));

        CreateInvoiceResponse response = service.createInvoice(CUSTOMER, request(null));

        assertThat(response.getGrandTotal()).isEqualByComparingTo("750000");
        ArgumentCaptor<Iterable<CartItem>> removed = ArgumentCaptor.forClass(Iterable.class);
        verify(cartItemRepository).deleteAll(removed.capture());
        assertThat(removed.getValue()).containsExactly(first, second);
    }

    @Test
    void nothingTickedCreatesNoOrderAndKeepsTheCart() {
        when(cartService.selectItems(CUSTOMER, List.of()))
                .thenThrow(new BadRequestException("Vui lòng chọn ít nhất một sản phẩm để thanh toán"));

        assertThatThrownBy(() -> service.createInvoice(CUSTOMER, request(List.of())))
                .isInstanceOf(BadRequestException.class);
        verify(invoiceRepository, never()).save(any());
        verify(cartItemRepository, never()).deleteAll(any(Iterable.class));
    }
}
