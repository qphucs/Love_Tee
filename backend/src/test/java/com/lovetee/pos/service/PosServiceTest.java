package com.lovetee.pos.service;

import com.lovetee.checkout.dto.AdminInvoiceDetailResponse;
import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.entity.PaymentTransaction;
import com.lovetee.checkout.repository.InvoiceRepository;
import com.lovetee.checkout.service.InvoiceCodeGenerator;
import com.lovetee.checkout.service.InvoiceStatusService;
import com.lovetee.checkout.service.InvoiceStockService;
import com.lovetee.checkout.service.ShopInvoiceService;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.inventory.entity.StockMovement;
import com.lovetee.inventory.repository.StockQuery;
import com.lovetee.inventory.service.InMemoryStock;
import com.lovetee.pos.dto.PosDtos.*;
import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.product.repository.ProductRepository;
import com.lovetee.product.repository.ProductVariantRepository;
import com.lovetee.product.service.ProductMapper;
import com.lovetee.product.service.ProductPricing;
import com.lovetee.product.service.PromotionLookup;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.staff.StaffAccessService;
import com.lovetee.staff.StaffAccessService.StaffMember;
import com.lovetee.voucher.service.VoucherApplication;
import com.lovetee.voucher.service.VoucherService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.math.BigDecimal;
import java.time.Clock;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Selling at the counter: one transaction that takes the stock (with ledger rows) and checks the payments. */
class PosServiceTest {

    private static final Clock CLOCK = Clock.fixed(InMemoryStock.NOW.atZone(InMemoryStock.VN).toInstant(), InMemoryStock.VN);

    private static final AuthenticatedUser POS1 = new AuthenticatedUser(5, "pos1@lovetee.com", "staff", null);
    /** The admin sells too: every admin has a staff profile (here staff 9) and a customer profile (40). */
    private static final AuthenticatedUser ADMIN = new AuthenticatedUser(1, "admin@lovetee.com", "admin", 40L);

    private InMemoryStock stock;
    private ProductVariantRepository variantRepository;
    private CustomerProfileRepository customerRepository;
    private VoucherService voucherService;
    private InvoiceRepository invoiceRepository;
    private InvoiceStatusService statusService;
    private PosService service;
    private final PosShiftService shiftService = PosShiftTestSupport.openShift();
    private StaffAccessService access;

    @BeforeEach
    void setUp() {
        stock = new InMemoryStock().stock(1, 20).stock(2, 1);
        access = mock(StaffAccessService.class);
        StaffMember seller = new StaffMember(5, "staff", 2, "Lê Thu Ngân");
        when(access.sellerOf(POS1)).thenReturn(seller);
        when(access.memberOf(POS1)).thenReturn(seller);
        StaffMember admin = new StaffMember(1, "admin", 9, "Quản trị viên");
        when(access.sellerOf(ADMIN)).thenReturn(admin);
        when(access.memberOf(ADMIN)).thenReturn(admin);
        variantRepository = mock(ProductVariantRepository.class);
        Product shirt = Product.builder().productId(1L).productName("Áo Thun Tình Yêu").isActive(true).build();
        when(variantRepository.findById(anyLong())).thenAnswer(call -> Optional.of(ProductVariant.builder()
                .variantId(call.getArgument(0)).sku("ATTY-" + call.getArgument(0)).size("M").color("White").isActive(true)
                .priceOverride(BigDecimal.valueOf(250_000)).product(shirt).build()));
        customerRepository = mock(CustomerProfileRepository.class);
        when(customerRepository.findById(40L)).thenReturn(Optional.of(
                CustomerProfile.builder().customerId(40L).fullName("Khách Quen").phone("0900000040").build()));
        voucherService = mock(VoucherService.class);
        invoiceRepository = mock(InvoiceRepository.class);
        when(invoiceRepository.save(any(Invoice.class))).thenAnswer(call -> {
            Invoice invoice = call.getArgument(0);
            invoice.setInvoiceId(77L);
            return invoice;
        });
        InvoiceCodeGenerator codes = mock(InvoiceCodeGenerator.class);
        when(codes.nextCode()).thenReturn("INV202610080001");
        statusService = mock(InvoiceStatusService.class);
        ShopInvoiceService shopInvoiceService = mock(ShopInvoiceService.class);
        when(shopInvoiceService.toDetail(any(), anyBoolean())).thenReturn(new AdminInvoiceDetailResponse());
        service = new PosService(access, mock(StockQuery.class), mock(ProductRepository.class), mock(PosSaleHoldService.class),
                variantRepository, mock(ProductMapper.class), customerRepository, voucherService, invoiceRepository, codes,
                new InvoiceStockService(stock.service), statusService, shopInvoiceService, mock(PosTransferService.class), shiftService,
                new ProductPricing(CLOCK, productId -> productId == 2L
                        ? Optional.of(new PromotionLookup.RunningPromotion(1, "KM000001", "Sale", 20, InMemoryStock.NOW.plusDays(1)))
                        : Optional.empty()),
                CLOCK);
    }

    private static OrderItem item(int variantId, int quantity) {
        OrderItem item = new OrderItem();
        item.setVariantId(variantId);
        item.setQuantity(quantity);
        return item;
    }

    /** A bank transfer taken from a counter QR (the id of that transfer request). */
    private static PaymentLine paidTransfer(long amount) {
        PaymentLine line = pay("bank_transfer", amount, null);
        line.setTransferId(1);
        return line;
    }

    private static PaymentLine pay(String method, long amount, Long cashGiven) {
        PaymentLine line = new PaymentLine();
        line.setMethod(method);
        line.setAmount(BigDecimal.valueOf(amount));
        line.setCashGiven(cashGiven == null ? null : BigDecimal.valueOf(cashGiven));
        return line;
    }

    /** Every counter sale names its buyer: customer #40 unless the test sets another one. */
    private static OrderRequest order(List<OrderItem> items, List<PaymentLine> payments) {
        OrderRequest request = new OrderRequest();
        request.setCustomerId(40L);
        request.setItems(items);
        request.setPayments(payments);
        return request;
    }

    private Invoice savedInvoice() {
        ArgumentCaptor<Invoice> saved = ArgumentCaptor.forClass(Invoice.class);
        verify(invoiceRepository).save(saved.capture());
        return saved.getValue();
    }

    @Test
    void sellingTwoShirtsCreatesACompletedPaidInvoiceAndTakesTheStoreStock() {
        CustomerProfile customer = CustomerProfile.builder().customerId(30L).fullName("Khách Mới").phone("0911222333").build();
        when(customerRepository.findById(30L)).thenReturn(Optional.of(customer));
        OrderRequest request = order(List.of(item(1, 2)), List.of(pay("cash", 200_000, 500_000L), paidTransfer(300_000)));
        request.setCustomerId(30L);

        service.checkout(POS1, request);

        Invoice invoice = savedInvoice();
        assertThat(invoice.getInvoiceChannel()).isEqualTo("pos");
        assertThat(invoice.getInvoiceStatus()).isEqualTo("completed");
        assertThat(invoice.getPaymentStatus()).isEqualTo("paid");
        assertThat(invoice.getSellerStaffId()).isEqualTo(2);
        assertThat(invoice.getShiftId()).isEqualTo(PosShiftTestSupport.SHIFT_ID);
        assertThat(invoice.getBuyerName()).isEqualTo("Khách Mới");
        assertThat(invoice.getGrandTotal()).isEqualByComparingTo("500000");
        assertThat(invoice.getDetails()).singleElement().satisfies(line -> {
            assertThat(line.getQuantity()).isEqualTo(2);
            assertThat(line.getSkuSnapshot()).isEqualTo("ATTY-1");
            assertThat(line.getLineTotal()).isEqualByComparingTo("500000");
        });
        assertThat(invoice.getTransactions()).extracting(PaymentTransaction::getPaymentMethod).containsExactly("cash", "bank_transfer");
        PaymentTransaction cash = invoice.getTransactions().get(0);
        assertThat(cash.getCashGiven()).isEqualByComparingTo("500000");
        assertThat(cash.getChangeAmount()).isEqualByComparingTo("300000");
        assertThat(invoice.getTransactions()).allMatch(payment -> "success".equals(payment.getStatus()));

        assertThat(stock.quantity(1)).isEqualTo(18);
        assertThat(stock.movements).singleElement().satisfies(movement -> {
            assertThat(movement.getType()).isEqualTo("pos_sale");
            assertThat(movement.getChangeQty()).isEqualTo(-2);
            assertThat(movement.getQtyAfter()).isEqualTo(18);
            assertThat(movement.getInvoiceId()).isEqualTo(77);
        });
        verify(statusService).recordCreation(invoice, 5, "Bán tại quầy");
    }

    @Test
    void sellingMoreThanTheStockFailsAndTakesNothing() {
        OrderRequest request = order(List.of(item(1, 2), item(2, 2)), List.of(pay("cash", 1_000_000, null)));

        assertThatThrownBy(() -> service.checkout(POS1, request))
                .isInstanceOf(ConflictException.class).hasMessageContaining("Không đủ hàng");

        // the variant before the short one was taken in memory only: the transaction rolls everything back
        assertThat(stock.movements).extracting(StockMovement::getVariantId).doesNotContain(2);
        verify(statusService, never()).recordCreation(any(), any(), any());
    }

    @Test
    void theSaleBelongsToTheOpenShift() {
        service.checkout(POS1, order(List.of(item(1, 1)), List.of(pay("cash", 250_000, null))));
        assertThat(savedInvoice().getShiftId()).isEqualTo(PosShiftTestSupport.SHIFT_ID);
        assertThat(stock.quantity(1)).isEqualTo(19);
    }

    @Test
    void withoutAnOpenShiftNothingIsSold() {
        when(shiftService.requireOpenShift(any(), anyString()))
                .thenThrow(new ConflictException("Chưa mở ca: hãy mở ca trước khi bán hàng"));

        assertThatThrownBy(() -> service.checkout(POS1, order(List.of(item(1, 1)), List.of(pay("cash", 250_000, null)))))
                .isInstanceOf(ConflictException.class).hasMessageContaining("Chưa mở ca");
        assertThat(stock.quantity(1)).isEqualTo(20);
        verify(invoiceRepository, never()).save(any());
    }

    @Test
    void vouchersNeedACustomer() {
        OrderRequest request = order(List.of(item(1, 1)), List.of(pay("cash", 250_000, null)));
        request.setCustomerId(null);
        request.setVoucherCodes(List.of("LOVE10"));
        assertThatThrownBy(() -> service.checkout(POS1, request)).isInstanceOf(BadRequestException.class);
        verifyNoInteractions(voucherService);
    }

    @Test
    void theAdminSellsAtTheCounterFromTheSameStock() {
        service.checkout(ADMIN, order(List.of(item(1, 3)), List.of(pay("cash", 750_000, null))));

        Invoice invoice = savedInvoice();
        assertThat(invoice.getSellerStaffId()).isEqualTo(9);
        assertThat(stock.quantity(1)).isEqualTo(17);
        verify(statusService).recordCreation(invoice, 1, "Bán tại quầy");
    }

    @Test
    void aSaleWithoutACustomerIsRefused() {
        OrderRequest request = order(List.of(item(1, 1)), List.of(paidTransfer(250_000)));
        request.setCustomerId(null);

        assertThatThrownBy(() -> service.checkout(POS1, request))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("Chọn khách hàng");
        assertThat(stock.quantity(1)).isEqualTo(20);
        verify(invoiceRepository, never()).save(any());
    }

    @Test
    void theBuyerOfTheSaleIsTheChosenCustomer() {
        when(voucherService.applyCodes(any(), any(), any(), any(), anyBoolean(), any())).thenReturn(new VoucherApplication(List.of(), List.of()));
        service.checkout(POS1, order(List.of(item(1, 1)), List.of(paidTransfer(250_000))));
        assertThat(savedInvoice().getBuyerName()).isEqualTo("Khách Quen");
        assertThat(savedInvoice().getCustomerId()).isEqualTo(40L);
    }

    @Nested
    class Payments {

        private final BigDecimal total = BigDecimal.valueOf(500_000);

        @Test
        void severalMethodsMustAddUpToTheTotal() {
            List<PaymentTransaction> payments = PosService.payments(
                    List.of(pay("cash", 200_000, 200_000L), paidTransfer(300_000)), total);
            assertThat(payments).hasSize(2);
        }

        @Test
        void aCardIsNoLongerAccepted() {
            assertThatThrownBy(() -> PosService.payments(List.of(pay("card_pos", 500_000, null)), total))
                    .isInstanceOf(BadRequestException.class).hasMessageContaining("không còn nhận thanh toán bằng thẻ");
            assertThatThrownBy(() -> PosService.payments(List.of(pay("cash", 200_000, null), pay("CARD_POS", 300_000, null)), total))
                    .isInstanceOf(BadRequestException.class).hasMessageContaining("thẻ");
        }

        @Test
        void aMissingAmountIsRefused() {
            assertThatThrownBy(() -> PosService.payments(List.of(pay("cash", 200_000, null), paidTransfer(200_000)), total))
                    .isInstanceOf(BadRequestException.class).hasMessageContaining("phải bằng");
        }

        @Test
        void tooMuchIsRefusedToo() {
            assertThatThrownBy(() -> PosService.payments(List.of(paidTransfer(600_000)), total))
                    .isInstanceOf(BadRequestException.class);
        }

        @Test
        void aTransferNeedsAConfirmedCounterQr() {
            assertThatThrownBy(() -> PosService.payments(List.of(pay("bank_transfer", 500_000, null)), total))
                    .isInstanceOf(BadRequestException.class).hasMessageContaining("mã QR");
        }

        @Test
        void cashGivenMustCoverTheCashPart() {
            assertThatThrownBy(() -> PosService.payments(List.of(pay("cash", 500_000, 400_000L)), total))
                    .isInstanceOf(BadRequestException.class).hasMessageContaining("Tiền khách đưa");
        }

        @Test
        void changeIsComputed() {
            PaymentTransaction cash = PosService.payments(List.of(pay("cash", 500_000, 1_000_000L)), total).get(0);
            assertThat(cash.getChangeAmount()).isEqualByComparingTo("500000");
        }

        @Test
        void onlyCounterMethodsAndOneLinePerMethod() {
            assertThatThrownBy(() -> PosService.payments(List.of(pay("cod", 500_000, null)), total))
                    .isInstanceOf(BadRequestException.class);
            assertThatThrownBy(() -> PosService.payments(List.of(pay("cash", 250_000, null), pay("cash", 250_000, null)), total))
                    .isInstanceOf(BadRequestException.class);
        }
    }

    @Test
    void aPairAtTheCounterIsTwoLinesAtThePairPriceAndASaleAppliesToSingles() {
        Product pairShirt = Product.builder().productId(2L).productName("Áo Cặp").isActive(true)
                .priceBase(BigDecimal.valueOf(250_000))
                .allowPair(true).pairPrice(BigDecimal.valueOf(380_000)).build();
        when(variantRepository.findById(anyLong())).thenAnswer(call -> Optional.of(ProductVariant.builder()
                .variantId(call.getArgument(0)).sku("AC-" + call.getArgument(0)).size("M").color("Black").isActive(true)
                .product(pairShirt).build()));
        OrderRequest request = order(List.of(item(1, 1)), List.of());
        OrderPair pair = new OrderPair();
        pair.setFirstVariantId(1);
        pair.setSecondVariantId(2);
        pair.setQuantity(1);
        request.setPairs(List.of(pair));

        Quote quote = service.quote(POS1, request);

        assertThat(quote.lines()).hasSize(3);
        assertThat(quote.subtotal()).isEqualByComparingTo("580000"); // single -20% 200.000 + pair 380.000
        assertThat(quote.lines().stream().filter(line -> "pair-1".equals(line.pairKey())))
                .hasSize(2).allSatisfy(line -> assertThat(line.pairPrice()).isEqualByComparingTo("380000"));
        assertThat(quote.lines().get(0).originalUnitPrice()).isEqualByComparingTo("250000");
    }

    @Test
    void aPairOfAProductNotSoldAsAPairIsRefused() {
        OrderRequest request = order(List.of(), List.of());
        OrderPair pair = new OrderPair();
        pair.setFirstVariantId(1);
        pair.setSecondVariantId(1);
        pair.setQuantity(1);
        request.setPairs(List.of(pair));
        assertThatThrownBy(() -> service.quote(POS1, request))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("chưa mở bán theo cặp");
    }
}
