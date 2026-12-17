package com.lovetee.returnrequest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.lovetee.account.service.AccountDirectory;
import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.entity.InvoiceDetail;
import com.lovetee.checkout.repository.InvoiceRefundRepository;
import com.lovetee.checkout.repository.InvoiceRepository;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.custominquiry.service.InquiryImageStorage;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.pos.dto.PosDtos.OrderItem;
import com.lovetee.pos.dto.PosReturnDtos.*;
import com.lovetee.pos.entity.PosReturn;
import com.lovetee.pos.entity.PosShift;
import com.lovetee.pos.repository.PosReturnRepository;
import com.lovetee.pos.service.OnlineReturnService;
import com.lovetee.pos.service.PosReturnService;
import com.lovetee.pos.service.PosShiftService;
import com.lovetee.product.repository.ProductVariantRepository;
import com.lovetee.returnrequest.CounterReturnDtos.Complete;
import com.lovetee.returnrequest.CounterReturnDtos.Create;
import com.lovetee.returnrequest.CounterReturnDtos.LineIn;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.staff.StaffAccessService;
import com.lovetee.staff.StaffAccessService.StaffMember;
import com.lovetee.staff.StaffProfileRepository;
import com.lovetee.wallet.repository.CustomerBankAccountRepository;
import com.lovetee.wallet.service.BankAccountService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.math.BigDecimal;
import java.time.*;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Đổi / trả tại quầy: the admin approves before anything moves; completed once, from the open shift. */
class CounterReturnServiceTest {

    private static final AuthenticatedUser STAFF = new AuthenticatedUser(20, "pos1@lovetee.com", "staff", null);
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 17, 10, 0);

    private final ReturnRequestRepository repository = mock(ReturnRequestRepository.class);
    private final InvoiceRepository invoices = mock(InvoiceRepository.class);
    private final PosReturnService posReturns = mock(PosReturnService.class);
    private final OnlineReturnService onlineReturns = mock(OnlineReturnService.class);
    private final PosShiftService shifts = mock(PosShiftService.class);
    private final StaffAccessService access = mock(StaffAccessService.class);
    private final List<ReturnRequest> rows = new ArrayList<>();
    private CounterReturnService service;
    private Invoice posInvoice;
    private Invoice onlineInvoice;

    @BeforeEach
    void setUp() {
        AccountDirectory accounts = mock(AccountDirectory.class);
        when(accounts.displayNames(any())).thenReturn(Map.of());
        ReturnRequestService requests = new ReturnRequestService(repository, invoices, onlineReturns, mock(BankAccountService.class),
                mock(CustomerProfileRepository.class), mock(InquiryImageStorage.class), mock(NotificationService.class),
                mock(PosReturnRepository.class), mock(InvoiceRefundRepository.class), mock(StaffProfileRepository.class), accounts,
                mock(ProductVariantRepository.class), new ObjectMapper(), Clock.fixed(NOW.atZone(ZONE).toInstant(), ZONE));
        service = new CounterReturnService(repository, requests, invoices, posReturns, onlineReturns, shifts, access,
                mock(CustomerProfileRepository.class), mock(CustomerBankAccountRepository.class), mock(BankAccountService.class),
                mock(NotificationService.class), new ObjectMapper(), Clock.fixed(NOW.atZone(ZONE).toInstant(), ZONE));
        when(access.sellerOf(STAFF)).thenReturn(new StaffMember(20, "staff", 5, "Lê Thu Ngân"));
        when(shifts.requireOpenShift(eq(5), anyString())).thenReturn(PosShift.builder().shiftId(7).staffId(5).build());

        posInvoice = invoice(40L, "INV40", "pos");
        onlineInvoice = invoice(41L, "INV41", "online");
        for (Invoice invoice : List.of(posInvoice, onlineInvoice)) {
            when(invoices.findById(invoice.getInvoiceId())).thenReturn(Optional.of(invoice));
            when(invoices.findForUpdate(invoice.getInvoiceId())).thenReturn(Optional.of(invoice));
        }
        when(posReturns.returnableOf(posInvoice)).thenReturn(new ReturnableInvoice(40L, "INV40", 1L, "Khách Quen", NOW.minusDays(1),
                NOW.plusDays(6), true, null, BigDecimal.valueOf(500_000), BigDecimal.ZERO,
                List.of(new ReturnableLine(400L, 3, "Áo Đôi", "AD-M", "Size: M", 2, 0, 2, BigDecimal.valueOf(250_000),
                        BigDecimal.valueOf(250_000))), List.of()));
        when(onlineReturns.returnable(41L)).thenReturn(new OnlineReturnable(41L, "INV41", 1L, "Khách Quen", NOW.minusDays(1),
                NOW.plusDays(6), true, null, BigDecimal.valueOf(330_000), BigDecimal.valueOf(30_000), false, BigDecimal.ZERO,
                List.of(new OnlineReturnableLine(410L, 3, "Áo Đôi", "AD-M", "Size: M", 1, 0, 1, false, false,
                        BigDecimal.valueOf(300_000), BigDecimal.valueOf(300_000))), List.of()));
        when(repository.saveAndFlush(any(ReturnRequest.class))).thenAnswer(call -> {
            ReturnRequest saved = call.getArgument(0);
            saved.setRequestId(rows.size() + 1);
            saved.setRequestCode("YCTH00000" + saved.getRequestId());
            rows.add(saved);
            return saved;
        });
        when(repository.save(any(ReturnRequest.class))).thenAnswer(call -> call.getArgument(0));
        when(repository.findForUpdate(anyInt())).thenAnswer(call -> rows.stream()
                .filter(row -> row.getRequestId().equals(call.getArgument(0))).findFirst());
        when(repository.findById(anyInt())).thenAnswer(call -> rows.stream()
                .filter(row -> row.getRequestId().equals(call.getArgument(0))).findFirst());
        when(repository.findByInvoiceIdOrderByRequestIdDesc(anyInt())).thenAnswer(call -> rows.stream()
                .filter(row -> row.getInvoiceId().equals(call.getArgument(0))).toList());
    }

    private static Invoice invoice(Long id, String code, String channel) {
        Invoice invoice = Invoice.builder().invoiceId(id).invoiceCode(code).invoiceChannel(channel).customerId(1L)
                .buyerName("Khách Quen").buyerPhone("0900000001").invoiceStatus("completed").build();
        InvoiceDetail detail = InvoiceDetail.builder().invoiceDetailId(id * 10).productNameSnapshot("Áo Đôi")
                .optionSnapshot("Size: M").quantity(2).unitPrice(BigDecimal.valueOf(250_000)).build();
        invoice.setDetails(new ArrayList<>(List.of(detail)));
        return invoice;
    }

    private static Create create(Long invoiceId, long detailId, String method) {
        LineIn line = new LineIn();
        line.setInvoiceDetailId(detailId);
        line.setQuantity(1);
        line.setDefective(true);
        Create request = new Create();
        request.setInvoiceId(invoiceId);
        request.setLines(List.of(line));
        request.setReason("Áo bị bung chỉ ở vai");
        request.setRefundMethod(method);
        return request;
    }

    @Test
    void aRequestWaitsForTheAdminAndMovesNothing() {
        var view = service.create(STAFF, create(40L, 400L, "cash"));

        assertThat(view.status()).isEqualTo("pending");
        assertThat(view.channel()).isEqualTo("counter");
        assertThat(view.lines().get(0).defective()).isTrue();
        assertThatThrownBy(() -> service.complete(STAFF, view.requestId(), new Complete()))
                .isInstanceOf(ConflictException.class).hasMessageContaining("chưa được admin duyệt");
        verify(posReturns, never()).createReturn(any(), any());
    }

    @Test
    void anInvoiceHasOneOpenRequestAtATime() {
        service.create(STAFF, create(40L, 400L, "cash"));

        assertThatThrownBy(() -> service.create(STAFF, create(40L, 400L, "cash")))
                .isInstanceOf(ConflictException.class).hasMessageContaining("đang có yêu cầu");
    }

    @Test
    void withoutAnOpenShiftNoRequestIsSent() {
        when(shifts.requireOpenShift(eq(5), anyString())).thenThrow(new ConflictException("Chưa mở ca"));
        assertThatThrownBy(() -> service.create(STAFF, create(40L, 400L, "cash"))).isInstanceOf(ConflictException.class);
        assertThat(rows).isEmpty();
    }

    @Test
    void aTransferNeedsAnAccountAndAnOnlineOrderIsNotExchanged() {
        assertThatThrownBy(() -> service.create(STAFF, create(40L, 400L, "bank_transfer")))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("số tài khoản");

        Create exchange = create(41L, 410L, "cash");
        OrderItem item = new OrderItem();
        item.setVariantId(4);
        item.setQuantity(1);
        exchange.setExchangeItems(List.of(item));
        assertThatThrownBy(() -> service.create(STAFF, exchange))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("không đổi");
    }

    @Test
    void anApprovedCounterSaleIsCompletedOnceThroughTheCounterReturn() {
        Integer id = service.create(STAFF, create(40L, 400L, "cash")).requestId();
        rows.get(0).setStatus(ReturnRequest.APPROVED);
        ReturnView back = new ReturnView(9, "TH000009", NOW, "Lê Thu Ngân", BigDecimal.valueOf(250_000),
                BigDecimal.valueOf(250_000), "cash", null, "Áo bị bung chỉ ở vai", List.of());
        when(posReturns.createReturn(eq(STAFF), any())).thenReturn(new ReturnResult(back, null));

        var done = service.complete(STAFF, id, new Complete());

        ArgumentCaptor<com.lovetee.pos.dto.PosReturnDtos.ReturnRequest> order =
                ArgumentCaptor.forClass(com.lovetee.pos.dto.PosReturnDtos.ReturnRequest.class);
        verify(posReturns).createReturn(eq(STAFF), order.capture());
        assertThat(order.getValue().getRefundMethod()).isEqualTo("cash");
        assertThat(order.getValue().getLines().get(0).isDefective()).isTrue();
        assertThat(done.request().status()).isEqualTo("completed");
        assertThat(rows.get(0).getReturnId()).isEqualTo(9);
        assertThatThrownBy(() -> service.complete(STAFF, id, new Complete()))
                .isInstanceOf(ConflictException.class).hasMessageContaining("Đã hoàn tất");
    }

    @Test
    void anOnlineOrderBroughtToTheCounterIsPaidFromTheOpenShift() {
        Integer id = service.create(STAFF, create(41L, 410L, "cash")).requestId();
        rows.get(0).setStatus(ReturnRequest.APPROVED);
        ReturnView back = new ReturnView(10, "TH000010", NOW, "Lê Thu Ngân", BigDecimal.valueOf(300_000),
                BigDecimal.valueOf(300_000), "cash", null, "Áo bị bung chỉ ở vai", List.of());
        PosReturn saved = PosReturn.builder().returnId(10).build();
        when(onlineReturns.createCounterReturn(eq(STAFF), eq(5), eq(41L), any(), any())).thenReturn(new OnlineReturnService.CounterOutcome(
                new OnlineReturnable(41L, "INV41", 1L, null, null, null, false, null, null, null, false, null, List.of(), List.of(back)),
                saved));

        service.complete(STAFF, id, null);

        ArgumentCaptor<OnlineReturnService.CounterRefund> refund = ArgumentCaptor.forClass(OnlineReturnService.CounterRefund.class);
        ArgumentCaptor<OnlineReturnRequest> order = ArgumentCaptor.forClass(OnlineReturnRequest.class);
        verify(onlineReturns).createCounterReturn(eq(STAFF), eq(5), eq(41L), order.capture(), refund.capture());
        assertThat(refund.getValue().shiftId()).isEqualTo(7);
        assertThat(refund.getValue().method()).isEqualTo("cash");
        assertThat(order.getValue().isShopFault()).isTrue(); // the defective unit makes it the shop's fault
        assertThat(rows.get(0).getStatus()).isEqualTo("completed");
    }
}
