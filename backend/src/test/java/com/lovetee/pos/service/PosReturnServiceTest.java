package com.lovetee.pos.service;

import com.lovetee.checkout.dto.AdminInvoiceDetailResponse;
import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.entity.InvoiceDetail;
import com.lovetee.checkout.repository.InvoiceRepository;
import com.lovetee.checkout.service.ShopInvoiceService;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.inventory.entity.StockMovement;
import com.lovetee.inventory.service.InMemoryStock;
import com.lovetee.pos.dto.PosDtos.OrderItem;
import com.lovetee.pos.dto.PosReturnDtos.*;
import com.lovetee.pos.entity.PosReturn;
import com.lovetee.pos.repository.PosReturnRepository;
import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.product.repository.ProductVariantRepository;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.staff.StaffAccessService;
import com.lovetee.staff.StaffAccessService.StaffMember;
import com.lovetee.staff.StaffProfileRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * Returns and exchanges at the counter: the money of a return (price x share paid, the last return takes the rest),
 * what may come back, and the stock ledger the goods leave behind.
 */
class PosReturnServiceTest {

    private static final AuthenticatedUser POS1 = new AuthenticatedUser(5, "pos1@lovetee.com", "staff", null);
    private static final LocalDateTime NOW = InMemoryStock.NOW;

    private InMemoryStock stock;
    private InvoiceRepository invoiceRepository;
    private PosReturnRepository returnRepository;
    private ProductVariantRepository variantRepository;
    private PosService posService;
    private com.lovetee.voucher.service.VoucherService voucherService;
    private PosReturnService service;
    private final List<PosReturn> savedReturns = new ArrayList<>();
    /** Variants whose product is discontinued. */
    private final List<Long> discontinuedVariants = new ArrayList<>();

    private com.lovetee.checkout.service.InvoiceWalletPayments walletPayments;

    @BeforeEach
    void setUp() {
        // the shirts were sold earlier: the shelf is empty and the ledger holds only what the returns do
        stock = new InMemoryStock().stock(1, 0).stock(2, 0);
        StaffAccessService access = mock(StaffAccessService.class);
        when(access.sellerOf(POS1)).thenReturn(new StaffMember(5, "staff", 2, "Lê Thu Ngân"));
        invoiceRepository = mock(InvoiceRepository.class);
        returnRepository = mock(PosReturnRepository.class);
        when(returnRepository.saveAndFlush(any(PosReturn.class))).thenAnswer(call -> {
            PosReturn saved = call.getArgument(0);
            saved.setReturnId(savedReturns.size() + 1);
            saved.setReturnCode(String.format("TH%06d", saved.getReturnId()));
            savedReturns.add(saved);
            return saved;
        });
        when(returnRepository.findByInvoiceIdOrderByReturnIdAsc(anyInt())).thenAnswer(call -> savedReturns.stream()
                .filter(item -> item.getInvoiceId().equals(call.getArgument(0))).toList());
        when(returnRepository.returnedQuantities(anyInt())).thenAnswer(call -> {
            Map<Long, Integer> sum = new TreeMap<>();
            savedReturns.forEach(item -> item.getLines().forEach(line -> sum.merge(line.getInvoiceDetailId(), line.getQuantity(), Integer::sum)));
            return sum.entrySet().stream().map(entry -> new Object[]{entry.getKey(), entry.getValue()}).toList();
        });
        variantRepository = mock(ProductVariantRepository.class);
        when(variantRepository.findById(anyLong())).thenAnswer(call -> {
            long id = call.getArgument(0);
            Product product = Product.builder().productId(id).productName("Áo #" + id).isActive(!discontinuedVariants.contains(id)).build();
            return Optional.of(ProductVariant.builder().variantId(id).sku("ATTY-" + id).isActive(true).product(product).build());
        });
        posService = mock(PosService.class);
        voucherService = mock(com.lovetee.voucher.service.VoucherService.class);
        ShopInvoiceService shopInvoiceService = mock(ShopInvoiceService.class);
        when(shopInvoiceService.toDetail(any(), anyBoolean())).thenReturn(new AdminInvoiceDetailResponse());
        walletPayments = mock(com.lovetee.checkout.service.InvoiceWalletPayments.class,
                call -> com.lovetee.checkout.entity.InvoiceRefund.builder().refundId(1).build());
        service = new PosReturnService(invoiceRepository, returnRepository, access, mock(StaffProfileRepository.class),
                stock.service, variantRepository, mock(com.lovetee.voucher.repository.InvoiceVoucherRepository.class), voucherService, posService, shopInvoiceService, PosShiftTestSupport.openShift(), walletPayments,
                mock(com.lovetee.returnrequest.ReturnRequestRepository.class),
                Clock.fixed(NOW.atZone(InMemoryStock.VN).toInstant(), InMemoryStock.VN));
    }

    // ---------------------------------------------------------------- fixtures

    private static InvoiceDetail line(long detailId, long variantId, int quantity, long unitPrice) {
        return InvoiceDetail.builder().invoiceDetailId(detailId)
                .variant(ProductVariant.builder().variantId(variantId).build())
                .productNameSnapshot("Áo #" + variantId).skuSnapshot("ATTY-" + variantId).quantity(quantity)
                .unitPrice(BigDecimal.valueOf(unitPrice)).lineTotal(BigDecimal.valueOf(unitPrice * quantity)).build();
    }

    /** A completed counter invoice sold two days ago; grandTotal below the subtotal means a voucher was used. */
    private Invoice posInvoice(long subtotal, long grandTotal, InvoiceDetail... lines) {
        Invoice invoice = Invoice.builder().invoiceId(10L).invoiceCode("INV202610060001").invoiceChannel("pos")
                .invoiceStatus("completed").completedAt(NOW.minusDays(2)).createdAt(NOW.minusDays(2))
                .subtotalAmount(BigDecimal.valueOf(subtotal)).grandTotal(BigDecimal.valueOf(grandTotal)).build();
        for (InvoiceDetail detail : lines) {
            invoice.addDetail(detail);
        }
        when(invoiceRepository.findForUpdate(10L)).thenReturn(Optional.of(invoice));
        when(invoiceRepository.findByInvoiceCode("INV202610060001")).thenReturn(Optional.of(invoice));
        return invoice;
    }

    private static ReturnRequest returning(String refundMethod, Object... detailAndQuantity) {
        ReturnRequest request = new ReturnRequest();
        request.setInvoiceId(10L);
        request.setReason("Khách đổi ý");
        request.setRefundMethod(refundMethod);
        request.setRefundBankName("Vietcombank");
        request.setRefundAccountNumber("0011 223344");
        request.setRefundAccountHolder("nguyen van a");
        for (int i = 0; i < detailAndQuantity.length; i += 2) {
            ReturnLineRequest line = new ReturnLineRequest();
            line.setInvoiceDetailId(((Number) detailAndQuantity[i]).longValue());
            line.setQuantity((Integer) detailAndQuantity[i + 1]);
            request.getLines().add(line);
        }
        return request;
    }

    /** The goods taken instead: the exchange invoice PosService would create has this total. */
    private ArgumentCaptor<BigDecimal> exchangeFor(ReturnRequest request, long newGoodsTotal) {
        OrderItem item = new OrderItem();
        item.setVariantId(2);
        item.setQuantity(1);
        request.setExchangeItems(List.of(item));
        Invoice exchange = Invoice.builder().invoiceId(11L).invoiceCode("INV202610080001")
                .grandTotal(BigDecimal.valueOf(newGoodsTotal)).build();
        ArgumentCaptor<BigDecimal> credit = ArgumentCaptor.forClass(BigDecimal.class);
        when(posService.checkout(eq(POS1), any(), credit.capture())).thenReturn(exchange);
        return credit;
    }

    private PosReturn lastSaved() {
        return savedReturns.get(savedReturns.size() - 1);
    }

    // ---------------------------------------------------------------- what may come back

    @Test
    void anInvoiceIsExchangedOnlyOnceAndTheExchangeInvoiceNeverComesBack() {
        posInvoice(250_000, 250_000, line(100, 1, 2, 125_000));
        when(returnRepository.existsByInvoiceId(10)).thenReturn(true);
        ReturnableInvoice exchanged = service.returnable(POS1, "INV202610060001");
        assertThat(exchanged.returnable()).isFalse();
        assertThat(exchanged.reason()).contains("đã đổi hàng một lần");

        when(returnRepository.existsByInvoiceId(10)).thenReturn(false);
        when(returnRepository.existsByExchangeInvoiceId(10)).thenReturn(true);
        ReturnableInvoice newGoods = service.returnable(POS1, "INV202610060001");
        assertThat(newGoods.returnable()).isFalse();
        assertThat(newGoods.reason()).contains("hàng đã đổi");
    }

    @Test
    void anOnlineInvoiceIsNotReturnableAtTheCounterAndSaysWhy() {
        Invoice invoice = posInvoice(250_000, 250_000, line(100, 1, 1, 250_000));
        invoice.setInvoiceChannel("online");

        ReturnableInvoice view = service.returnable(POS1, "inv202610060001");

        assertThat(view.returnable()).isFalse();
        assertThat(view.reason()).contains("đơn online");
        assertThatThrownBy(() -> service.createReturn(POS1, returning("cash", 100L, 1)))
                .isInstanceOf(ConflictException.class).hasMessageContaining("đơn online");
        assertThat(savedReturns).isEmpty();
        assertThat(stock.movements).isEmpty();
    }

    @Test
    void onlyACompletedInvoiceIsReturnable() {
        for (String status : List.of("pending", "cancelled", "refunded")) {
            Invoice invoice = posInvoice(250_000, 250_000, line(100, 1, 1, 250_000));
            invoice.setInvoiceStatus(status);

            ReturnableInvoice view = service.returnable(POS1, "INV202610060001");

            assertThat(view.returnable()).as(status).isFalse();
            assertThat(view.reason()).as(status).contains("không ở trạng thái hoàn thành");
        }
    }

    @Test
    void anInvoiceCompletedMoreThanSevenDaysAgoIsTooLateButExactlySevenDaysIsStillFine() {
        Invoice invoice = posInvoice(250_000, 250_000, line(100, 1, 1, 250_000));

        invoice.setCompletedAt(NOW.minusDays(PosReturnService.RETURN_DAYS));
        assertThat(service.returnable(POS1, "INV202610060001").returnable()).isTrue();

        invoice.setCompletedAt(NOW.minusDays(PosReturnService.RETURN_DAYS).minusSeconds(1));
        ReturnableInvoice late = service.returnable(POS1, "INV202610060001");
        assertThat(late.returnable()).isFalse();
        assertThat(late.reason()).contains("quá hạn").contains("7 ngày");
        assertThatThrownBy(() -> service.createReturn(POS1, returning("cash", 100L, 1)))
                .isInstanceOf(ConflictException.class).hasMessageContaining("quá hạn");
    }

    @Test
    void anUnknownInvoiceCodeIsNotFound() {
        assertThatThrownBy(() -> service.returnable(POS1, "NOPE")).isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void theUnitValueIsThePriceTimesTheSharePaidRoundedHalfUpToTheDongAndNeverAboveThePrice() {
        // 2 shirts at 1.001 paid 1.001 in all (a voucher took half): one unit is worth 500,5 -> 501
        posInvoice(2_002, 1_001, line(100, 1, 2, 1_001));
        ReturnableLine half = service.returnable(POS1, "INV202610060001").lines().get(0);
        assertThat(half.unitPrice()).isEqualByComparingTo("1001");
        assertThat(half.unitValue()).isEqualByComparingTo("501");
        assertThat(half.returnable()).isEqualTo(2);

        // a grand total above the subtotal never makes a unit worth more than its price
        posInvoice(200_000, 230_000, line(100, 1, 2, 100_000));
        assertThat(service.returnable(POS1, "INV202610060001").lines().get(0).unitValue()).isEqualByComparingTo("100000");
    }

    // ---------------------------------------------------------------- the money of a return

    @Test
    void aPartialReturnIsWorthTheUnitValueTimesTheQuantity() {
        // 3 shirts at 100.000, paid 250.000 -> 83.333,33 each, 2 units = 166.667 after rounding the line
        posInvoice(300_000, 250_000, line(100, 1, 3, 100_000));

        ReturnResult result = service.createReturn(POS1, returning("cash", 100L, 2));

        assertThat(result.returned().returnedValue()).isEqualByComparingTo("166667");
        assertThat(result.returned().refundAmount()).isEqualByComparingTo("166667");
        assertThat(result.returned().refundMethod()).isEqualTo("cash");
        assertThat(lastSaved().getLines()).singleElement().satisfies(returned -> {
            assertThat(returned.getQuantity()).isEqualTo(2);
            assertThat(returned.getReturnedValue()).isEqualByComparingTo("166667");
        });
    }

    @Test
    void lastReturnTakesTheRemainderSoReturnsAddUpToTheInvoiceTotal() {
        posInvoice(300_000, 250_000, line(100, 1, 3, 100_000));

        BigDecimal first = service.createReturn(POS1, returning("cash", 100L, 1)).returned().returnedValue();
        BigDecimal second = service.createReturn(POS1, returning("cash", 100L, 1)).returned().returnedValue();
        BigDecimal last = service.createReturn(POS1, returning("bank_transfer", 100L, 1)).returned().returnedValue();

        assertThat(first).isEqualByComparingTo("83333");
        assertThat(second).isEqualByComparingTo("83333");
        assertThat(last).isEqualByComparingTo("83334");
        assertThat(first.add(second).add(last)).isEqualByComparingTo("250000");
        ReturnableInvoice after = service.returnable(POS1, "INV202610060001");
        assertThat(after.alreadyReturned()).isEqualByComparingTo("250000");
        assertThat(after.returnable()).isFalse();
        assertThat(after.reason()).contains("trả hết");
    }

    @Test
    void returningEverythingAtOnceRefundsExactlyWhatTheCustomerPaid() {
        posInvoice(300_000, 250_000, line(100, 1, 2, 100_000), line(101, 2, 1, 100_000));

        ReturnResult result = service.createReturn(POS1, returning("cash", 100L, 2, 101L, 1));

        assertThat(result.returned().returnedValue()).isEqualByComparingTo("250000");
        assertThat(result.returned().refundAmount()).isEqualByComparingTo("250000");
        verify(voucherService).releaseVouchersOfInvoice(anyInt()); // the whole sale is back: its vouchers go back
    }

    @Test
    void aPartialReturnKeepsTheVoucherUsed() {
        posInvoice(300_000, 250_000, line(100, 1, 3, 100_000));

        service.createReturn(POS1, returning("cash", 100L, 1));

        verify(voucherService, never()).releaseVouchersOfInvoice(anyInt());
    }

    @Test
    void youCannotReturnMoreThanWasSoldMinusWhatCameBackAndTheSkuIsNamed() {
        posInvoice(300_000, 300_000, line(100, 1, 3, 100_000));
        service.createReturn(POS1, returning("cash", 100L, 2));

        assertThatThrownBy(() -> service.createReturn(POS1, returning("cash", 100L, 2)))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("ATTY-1").hasMessageContaining("chỉ còn trả được 1")
                .hasMessageContaining("đã bán 3").hasMessageContaining("đã trả 2");
        assertThat(savedReturns).hasSize(1);
        assertThat(stock.quantity(1)).isEqualTo(2);
    }

    @Test
    void aReturnPaidBackByTransferNeedsTheCustomersAccountAndWaitsForTheAdmin() {
        posInvoice(250_000, 250_000, line(100, 1, 1, 250_000));
        ReturnRequest missing = returning("bank_transfer", 100L, 1);
        missing.setRefundAccountNumber("");

        assertThatThrownBy(() -> service.createReturn(POS1, missing)).isInstanceOf(BadRequestException.class);
        assertThat(stock.movements).isEmpty();
        verifyNoInteractions(walletPayments);

        service.createReturn(POS1, returning("bank_transfer", 100L, 1));

        verify(walletPayments).recordCounterTransfer(any(), eq(BigDecimal.valueOf(250_000)), eq("Vietcombank"),
                eq("0011223344"), eq("NGUYEN VAN A"), any(), any());
        assertThat(savedReturns.get(0).getRefundId()).isEqualTo(1);
    }

    @Test
    void aReturnNeedsCashOrBankTransferToGiveTheMoneyBackAndChangesNothingWhenItIsMissing() {
        posInvoice(250_000, 250_000, line(100, 1, 1, 250_000));

        for (String method : new String[]{null, "", "  ", "card", "wallet"}) {
            assertThatThrownBy(() -> service.createReturn(POS1, returning(method, 100L, 1)))
                    .as("refundMethod=" + method)
                    .isInstanceOf(BadRequestException.class).hasMessageContaining("Chọn cách hoàn");
        }
        assertThat(savedReturns).isEmpty();
        assertThat(stock.movements).isEmpty();

        ReturnResult accepted = service.createReturn(POS1, returning(" Bank_Transfer ", 100L, 1));
        assertThat(accepted.returned().refundMethod()).isEqualTo("bank_transfer");
    }

    @Test
    void aReturnOfNothingOrOfALineOfAnotherInvoiceIsRefused() {
        posInvoice(250_000, 250_000, line(100, 1, 1, 250_000));

        assertThatThrownBy(() -> service.createReturn(POS1, returning("cash")))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("ít nhất một món");
        assertThatThrownBy(() -> service.createReturn(POS1, returning("cash", 999L, 1)))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("#999");
        assertThat(savedReturns).isEmpty();
    }

    // ---------------------------------------------------------------- exchanges

    @Test
    void exchangingForDearerGoodsPaysWithTheReturnedValueAndTheCustomerPaysTheRest() {
        posInvoice(200_000, 200_000, line(100, 1, 1, 200_000));
        ReturnRequest request = returning(null, 100L, 1);
        ArgumentCaptor<BigDecimal> credit = exchangeFor(request, 500_000);

        ReturnResult result = service.createReturn(POS1, request);

        // the returned value goes to the new invoice as 'exchange' payment, the payments of the request pay the 300.000 left
        assertThat(credit.getValue()).isEqualByComparingTo("200000");
        assertThat(result.returned().returnedValue()).isEqualByComparingTo("200000");
        assertThat(result.returned().refundAmount()).isEqualByComparingTo("0");
        assertThat(result.returned().refundMethod()).isNull();
        assertThat(result.exchangeInvoice()).isNotNull();
        assertThat(lastSaved().getExchangeInvoiceId()).isEqualTo(11);
    }

    @Test
    void exchangingForCheaperGoodsRefundsTheDifferenceByTheChosenMethod() {
        posInvoice(200_000, 200_000, line(100, 1, 1, 200_000));
        ReturnRequest withoutMethod = returning(null, 100L, 1);
        exchangeFor(withoutMethod, 150_000);

        assertThatThrownBy(() -> service.createReturn(POS1, withoutMethod))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("Chọn cách hoàn");
        assertThat(savedReturns).isEmpty();

        ReturnRequest request = returning("cash", 100L, 1);
        exchangeFor(request, 150_000);
        ReturnResult result = service.createReturn(POS1, request);

        assertThat(result.returned().returnedValue()).isEqualByComparingTo("200000");
        assertThat(result.returned().refundAmount()).isEqualByComparingTo("50000");
        assertThat(result.returned().refundMethod()).isEqualTo("cash");
    }

    @Test
    void exchangingForGoodsOfTheSameValueGivesNoMoneyBackAndNeedsNoRefundMethod() {
        posInvoice(200_000, 200_000, line(100, 1, 1, 200_000));
        ReturnRequest request = returning(null, 100L, 1);
        exchangeFor(request, 200_000);

        ReturnResult result = service.createReturn(POS1, request);

        assertThat(result.returned().refundAmount()).isEqualByComparingTo("0");
        assertThat(result.returned().refundMethod()).isNull();
    }

    // ---------------------------------------------------------------- stock

    @Test
    void everyReturnedLineGoesBackToTheShelfWithAPosReturnMovementAndTheStockEqualsTheLedger() {
        posInvoice(500_000, 500_000, line(100, 1, 2, 100_000), line(101, 2, 3, 100_000));

        service.createReturn(POS1, returning("cash", 100L, 2, 101L, 1));

        assertThat(stock.movements).extracting(StockMovement::getType).containsExactly("pos_return", "pos_return");
        assertThat(stock.movements).extracting(StockMovement::getVariantId).containsExactlyInAnyOrder(1, 2);
        assertThat(stock.movements).allSatisfy(movement -> assertThat(movement.getInvoiceId()).isEqualTo(10));
        assertThat(stock.quantity(1)).isEqualTo(2);
        assertThat(stock.quantity(2)).isEqualTo(1);
        assertThat(stock.ledgerTotal(1)).isEqualTo(stock.quantity(1));
        assertThat(stock.ledgerTotal(2)).isEqualTo(stock.quantity(2));
    }

    @Test
    void goodsOfADiscontinuedProductComeBackAndLeaveAgainSoTheShelfStaysAtZero() {
        discontinuedVariants.add(1L);
        posInvoice(250_000, 250_000, line(100, 1, 2, 125_000));

        service.createReturn(POS1, returning("cash", 100L, 2));

        assertThat(stock.movements).extracting(StockMovement::getType).containsExactly("pos_return", "discontinue");
        assertThat(stock.movements).extracting(StockMovement::getChangeQty).containsExactly(2, -2);
        assertThat(stock.quantity(1)).isZero();
        assertThat(stock.ledgerTotal(1)).isZero();
    }
}
