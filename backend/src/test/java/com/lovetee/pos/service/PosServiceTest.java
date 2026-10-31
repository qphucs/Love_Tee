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
import com.lovetee.pos.entity.PosShift;
import com.lovetee.pos.repository.PosShiftRepository;
import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.product.repository.ProductRepository;
import com.lovetee.product.repository.ProductVariantRepository;
import com.lovetee.product.service.ProductMapper;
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

    private static final AuthenticatedUser POS1 = new AuthenticatedUser(5, "pos1@lovetee.com", "staff", null);
    /** The admin sells too: every admin has a staff profile (here staff 9) and a customer profile (40). */
    private static final AuthenticatedUser ADMIN = new AuthenticatedUser(1, "admin@lovetee.com", "admin", 40L);

    private InMemoryStock stock;
    private PosShiftRepository shiftRepository;
    private ProductVariantRepository variantRepository;
    private CustomerProfileRepository customerRepository;
    private VoucherService voucherService;
    private InvoiceRepository invoiceRepository;
    private InvoiceStatusService statusService;
    private PosService service;
    private StaffAccessService access;
    private final PosShift shift = PosShift.builder().shiftId(3).staffId(2)
            .initialCash(BigDecimal.valueOf(1_000_000)).build();

    @BeforeEach
    void setUp() {
        stock = new InMemoryStock().stock(1, 20).stock(2, 1);
        shiftRepository = mock(PosShiftRepository.class);
        when(shiftRepository.findOpenByStaffId(2)).thenReturn(Optional.of(shift));
        when(shiftRepository.findForUpdate(3)).thenReturn(Optional.of(shift));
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
        com.lovetee.pos.repository.PosReturnRepository returns = mock(com.lovetee.pos.repository.PosReturnRepository.class);
        when(returns.cashRefundsOf(any())).thenReturn(BigDecimal.ZERO);
        when(returns.returnedValueOf(any())).thenReturn(BigDecimal.ZERO);
        service = new PosService(shiftRepository, access, mock(StockQuery.class), mock(ProductRepository.class),
                variantRepository, mock(ProductMapper.class), customerRepository, voucherService, invoiceRepository, codes,
                new InvoiceStockService(stock.service), statusService, mock(com.lovetee.staff.StaffProfileRepository.class), shopInvoiceService, mock(PosTransferService.class),
                returns, Clock.fixed(InMemoryStock.NOW.atZone(InMemoryStock.VN).toInstant(), InMemoryStock.VN));
    }

    private static OrderItem item(int variantId, int quantity) {
        OrderItem item = new OrderItem();
        item.setVariantId(variantId);
        item.setQuantity(quantity);
        return item;
    }

    private static PaymentLine pay(String method, long amount, Long cashGiven) {
        PaymentLine line = new PaymentLine();
        line.setMethod(method);
        line.setAmount(BigDecimal.valueOf(amount));
        line.setCashGiven(cashGiven == null ? null : BigDecimal.valueOf(cashGiven));
        return line;
    }

    private static OrderRequest order(List<OrderItem> items, List<PaymentLine> payments) {
        OrderRequest request = new OrderRequest();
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
        OrderRequest request = order(List.of(item(1, 2)), List.of(pay("cash", 200_000, 500_000L), pay("bank_transfer", 300_000, null)));
        request.setCustomerId(30L);

        service.checkout(POS1, request);

        Invoice invoice = savedInvoice();
        assertThat(invoice.getInvoiceChannel()).isEqualTo("pos");
        assertThat(invoice.getInvoiceStatus()).isEqualTo("completed");
        assertThat(invoice.getPaymentStatus()).isEqualTo("paid");
        assertThat(invoice.getSellerStaffId()).isEqualTo(2);
        assertThat(invoice.getShiftId()).isEqualTo(3);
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
    void noSaleWithoutAnOpenShift() {
        when(shiftRepository.findOpenByStaffId(2)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.checkout(POS1, order(List.of(item(1, 1)), List.of(pay("cash", 250_000, null)))))
                .isInstanceOf(ConflictException.class).hasMessageContaining("mở ca");
        verify(invoiceRepository, never()).save(any());
    }

    @Test
    void vouchersNeedACustomer() {
        OrderRequest request = order(List.of(item(1, 1)), List.of(pay("cash", 250_000, null)));
        request.setVoucherCodes(List.of("LOVE10"));
        assertThatThrownBy(() -> service.checkout(POS1, request)).isInstanceOf(BadRequestException.class);
        verifyNoInteractions(voucherService);
    }

    @Test
    void theAdminOpensAShiftAndSellsAtTheCounterFromTheSameStock() {
        PosShift adminShift = PosShift.builder().shiftId(8).staffId(9).initialCash(BigDecimal.ZERO).build();
        when(shiftRepository.findOpenByStaffId(9)).thenReturn(Optional.empty());
        when(shiftRepository.saveAndFlush(any(PosShift.class))).thenReturn(adminShift);
        OpenShiftRequest open = new OpenShiftRequest();
        open.setInitialCash(BigDecimal.ZERO);

        service.openShift(ADMIN, open);
        ArgumentCaptor<PosShift> opened = ArgumentCaptor.forClass(PosShift.class);
        verify(shiftRepository).saveAndFlush(opened.capture());
        assertThat(opened.getValue().getStaffId()).isEqualTo(9);

        // pos1 keeps their own shift open at the same time (one open shift per person, several people)
        when(shiftRepository.findOpenByStaffId(9)).thenReturn(Optional.of(adminShift));
        when(shiftRepository.findForUpdate(8)).thenReturn(Optional.of(adminShift));
        service.checkout(ADMIN, order(List.of(item(1, 3)), List.of(pay("cash", 750_000, null))));

        Invoice invoice = savedInvoice();
        assertThat(invoice.getSellerStaffId()).isEqualTo(9);
        assertThat(invoice.getShiftId()).isEqualTo(8);
        assertThat(stock.quantity(1)).isEqualTo(17);
        verify(statusService).recordCreation(invoice, 1, "Bán tại quầy");
    }

    @Test
    void walkInCustomerIsKhachLe() {
        when(voucherService.applyCodes(any(), any(), any(), any(), anyBoolean())).thenReturn(new VoucherApplication(List.of(), List.of()));
        service.checkout(POS1, order(List.of(item(1, 1)), List.of(pay("card_pos", 250_000, null))));
        assertThat(savedInvoice().getBuyerName()).isEqualTo("Khách lẻ");
        assertThat(savedInvoice().getCustomerId()).isNull();
    }

    @Nested
    class Payments {

        private final BigDecimal total = BigDecimal.valueOf(500_000);

        @Test
        void severalMethodsMustAddUpToTheTotal() {
            List<PaymentTransaction> payments = PosService.payments(
                    List.of(pay("cash", 200_000, 200_000L), pay("bank_transfer", 200_000, null), pay("card_pos", 100_000, null)), total);
            assertThat(payments).hasSize(3);
        }

        @Test
        void aMissingAmountIsRefused() {
            assertThatThrownBy(() -> PosService.payments(List.of(pay("cash", 200_000, null), pay("bank_transfer", 200_000, null)), total))
                    .isInstanceOf(BadRequestException.class).hasMessageContaining("phải bằng");
        }

        @Test
        void tooMuchIsRefusedToo() {
            assertThatThrownBy(() -> PosService.payments(List.of(pay("bank_transfer", 600_000, null)), total))
                    .isInstanceOf(BadRequestException.class);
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
}
