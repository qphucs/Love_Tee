package com.lovetee.pos.service;

import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.entity.InvoiceDetail;
import com.lovetee.checkout.repository.InvoiceRepository;
import com.lovetee.checkout.service.ShopInvoiceService;
import com.lovetee.inventory.entity.StockMovementType;
import com.lovetee.inventory.service.InventoryService;
import com.lovetee.pos.dto.PosReturnDtos.ReturnLineRequest;
import com.lovetee.pos.dto.PosReturnDtos.ReturnRequest;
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

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

/** Đổi / trả tại quầy, hàng lỗi: what comes back to the stock, and what never does (torn / dirty goods). */
class PosReturnDefectiveTest {

    private static final AuthenticatedUser STAFF = new AuthenticatedUser(20, "pos1@lovetee.com", "staff", null);
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final InvoiceRepository invoiceRepository = mock(InvoiceRepository.class);
    private final PosReturnRepository returnRepository = mock(PosReturnRepository.class);
    private final StaffAccessService staffAccessService = mock(StaffAccessService.class);
    private final InventoryService inventoryService = mock(InventoryService.class);
    private final ProductVariantRepository variantRepository = mock(ProductVariantRepository.class);
    private PosReturnService service;

    private static PosShiftService openShift() {
        return PosShiftTestSupport.openShift();
    }

    @BeforeEach
    void setUp() {
        Clock clock = Clock.fixed(Instant.parse("2026-11-02T08:00:00Z"), ZONE);
        service = new PosReturnService(invoiceRepository, returnRepository, staffAccessService,
                mock(StaffProfileRepository.class), inventoryService, variantRepository,
                mock(com.lovetee.voucher.repository.InvoiceVoucherRepository.class), mock(com.lovetee.voucher.service.VoucherService.class), mock(PosService.class),
                mock(ShopInvoiceService.class), openShift(),
                mock(com.lovetee.checkout.service.InvoiceWalletPayments.class,
                        call -> com.lovetee.checkout.entity.InvoiceRefund.builder().refundId(1).build()),
                mock(com.lovetee.returnrequest.ReturnRequestRepository.class), clock);
        when(staffAccessService.sellerOf(STAFF)).thenReturn(new StaffMember(20, "staff", 5, "Lê Thu Ngân"));
        when(returnRepository.saveAndFlush(any(PosReturn.class))).thenAnswer(call -> call.getArgument(0));

        Invoice invoice = Invoice.builder().invoiceId(48L).invoiceCode("INV202611020002").invoiceChannel("pos")
                .invoiceStatus("completed").completedAt(LocalDateTime.of(2026, 11, 1, 10, 0))
                .subtotalAmount(BigDecimal.valueOf(500_000)).grandTotal(BigDecimal.valueOf(500_000)).build();
        invoice.getDetails().add(line(66L, 101L, "ATTY-M-W", 2));
        invoice.getDetails().add(line(67L, 102L, "HD-M-B", 1));
        when(invoiceRepository.findForUpdate(48L)).thenReturn(Optional.of(invoice));
        Product onSale = Product.builder().isActive(true).build();
        when(variantRepository.findById(any())).thenAnswer(call ->
                Optional.of(ProductVariant.builder().variantId(call.getArgument(0)).product(onSale).isActive(true).build()));
    }

    private static InvoiceDetail line(Long id, Long variantId, String sku, int quantity) {
        return InvoiceDetail.builder().invoiceDetailId(id).variant(ProductVariant.builder().variantId(variantId).build())
                .skuSnapshot(sku).productNameSnapshot(sku).quantity(quantity)
                .unitPrice(BigDecimal.valueOf(100_000)).lineTotal(BigDecimal.valueOf(100_000L * quantity)).build();
    }

    private static ReturnLineRequest returned(Long invoiceDetailId, int quantity, boolean defective) {
        ReturnLineRequest line = new ReturnLineRequest();
        line.setInvoiceDetailId(invoiceDetailId);
        line.setQuantity(quantity);
        line.setDefective(defective);
        return line;
    }

    @Test
    void defectiveGoodsComeBackThenLeaveAsDisposedWhileGoodOnesGoBackOnSale() {
        ReturnRequest request = new ReturnRequest();
        request.setInvoiceId(48L);
        request.setReason("áo rách");
        request.setRefundMethod("cash");
        request.setLines(List.of(returned(66L, 1, true), returned(67L, 1, false)));

        service.createReturn(STAFF, request);

        // the torn item: in, then out at once as disposed (never counted as stock to sell)
        verify(inventoryService).change(eq(101), eq(1), eq(StockMovementType.POS_RETURN), anyString(), eq(48), eq(20));
        verify(inventoryService).change(eq(101), eq(-1), eq(StockMovementType.DISPOSE), anyString(), eq(48), eq(20));
        // the good item: back on sale, nothing more
        verify(inventoryService).change(eq(102), eq(1), eq(StockMovementType.POS_RETURN), anyString(), eq(48), eq(20));
        verify(inventoryService, never()).change(eq(102), anyInt(), eq(StockMovementType.DISPOSE), anyString(), any(), any());
        verify(inventoryService, never()).change(anyInt(), anyInt(), eq(StockMovementType.DISCONTINUE), anyString(), any(), any());
    }

    @Test
    void theCustomerIsRefundedTheSameForDefectiveGoods() {
        ReturnRequest request = new ReturnRequest();
        request.setInvoiceId(48L);
        request.setReason("áo rách");
        request.setRefundMethod("cash");
        request.setLines(List.of(returned(66L, 1, true)));

        var result = service.createReturn(STAFF, request);

        assertThat(result.returned().refundAmount()).isEqualByComparingTo("100000");
        assertThat(result.returned().refundMethod()).isEqualTo("cash");
    }
}
