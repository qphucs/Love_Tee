package com.lovetee.returnrequest;

import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.entity.InvoiceDetail;
import com.lovetee.checkout.repository.InvoiceRepository;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.custominquiry.service.InquiryImageStorage;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.pos.dto.PosReturnDtos.OnlineReturnable;
import com.lovetee.pos.dto.PosReturnDtos.OnlineReturnableLine;
import com.lovetee.pos.service.OnlineReturnService;
import com.lovetee.wallet.service.BankAccountService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.multipart.MultipartFile;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

/** A customer's return request: photos when the shop is at fault, custom shirts, one open request per order. */
class ReturnRequestServiceTest {

    private final List<ReturnRequest> rows = new ArrayList<>();
    private ReturnRequestService service;

    @BeforeEach
    void setUp() {
        Invoice invoice = Invoice.builder().invoiceId(40L).invoiceCode("INV40").customerId(1L).receiverName("Khách").build();
        invoice.addDetail(InvoiceDetail.builder().invoiceDetailId(1L).quantity(2).productNameSnapshot("Áo thường").build());
        invoice.addDetail(InvoiceDetail.builder().invoiceDetailId(2L).quantity(1).productNameSnapshot("Áo in").build());

        ReturnRequestRepository repository = mock(ReturnRequestRepository.class);
        when(repository.findByInvoiceIdOrderByRequestIdDesc(40)).thenAnswer(call -> rows);
        when(repository.saveAndFlush(any())).thenAnswer(call -> {
            ReturnRequest request = call.getArgument(0);
            request.setRequestId(1);
            rows.add(request);
            return request;
        });
        when(repository.findById(1)).thenAnswer(call -> rows.stream().findFirst());
        when(repository.findForUpdate(1)).thenAnswer(call -> rows.stream().findFirst());
        when(repository.save(any())).thenAnswer(call -> call.getArgument(0));
        InvoiceRepository invoices = mock(InvoiceRepository.class);
        when(invoices.findById(40L)).thenReturn(Optional.of(invoice));
        OnlineReturnService returns = mock(OnlineReturnService.class);
        when(returns.returnable(40L)).thenReturn(new OnlineReturnable(40L, "INV40", 1L, null, null,
                LocalDateTime.of(2026, 12, 20, 0, 0), true, null, BigDecimal.TEN, BigDecimal.ZERO, false, BigDecimal.ZERO,
                List.of(line(1L, 2, false), line(2L, 1, true)), List.of()));
        InquiryImageStorage storage = mock(InquiryImageStorage.class);
        when(storage.store(any(), anyInt(), anyString()))
                .thenReturn(new InquiryImageStorage.StoredImage("return-requests/a.jpg", "image/jpeg", 3));
        service = new ReturnRequestService(repository, invoices, returns, mock(BankAccountService.class),
                mock(CustomerProfileRepository.class), storage, mock(NotificationService.class),
                mock(com.lovetee.pos.repository.PosReturnRepository.class),
                mock(com.lovetee.checkout.repository.InvoiceRefundRepository.class),
                mock(com.lovetee.staff.StaffProfileRepository.class),
                mock(com.lovetee.account.service.AccountDirectory.class),
                mock(com.lovetee.product.repository.ProductVariantRepository.class),
                new com.fasterxml.jackson.databind.ObjectMapper(),
                Clock.system(ZoneId.of("Asia/Ho_Chi_Minh")));
    }

    private static OnlineReturnableLine line(long id, int quantity, boolean custom) {
        return new OnlineReturnableLine(id, 5, "Áo " + id, "SKU", "M", quantity, 0, quantity, custom, false,
                BigDecimal.TEN, BigDecimal.TEN);
    }

    private static ReturnRequestDtos.Create request(String reasonType, long detailId, int quantity) {
        ReturnRequestDtos.Item item = new ReturnRequestDtos.Item();
        item.setInvoiceDetailId(detailId);
        item.setQuantity(quantity);
        ReturnRequestDtos.Create create = new ReturnRequestDtos.Create();
        create.setLines(new ArrayList<>(List.of(item)));
        create.setReasonType(reasonType);
        create.setReason("Mô tả");
        create.setRefundMethod("wallet");
        return create;
    }

    private static List<MultipartFile> photo() {
        return List.of(new MockMultipartFile("images", "a.jpg", "image/jpeg", new byte[]{1, 2, 3}));
    }

    @Test
    void aFaultNeedsAPhotoAndAChangeOfMindDoesNot() {
        assertThatThrownBy(() -> service.create(1L, 40L, request("defective", 1L, 1), null))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("ảnh");

        ReturnRequestDtos.View view = service.create(1L, 40L, request("change_mind", 1L, 1), null);

        assertThat(view.status()).isEqualTo("pending");
    }

    @Test
    void aCustomShirtOnlyComesBackWhenTheShopIsAtFault() {
        assertThatThrownBy(() -> service.create(1L, 40L, request("change_mind", 2L, 1), null))
                .isInstanceOf(BadRequestException.class);

        assertThat(service.create(1L, 40L, request("wrong_item", 2L, 1), photo()).imageCount()).isEqualTo(1);
    }

    @Test
    void oneOpenRequestPerOrderAndADecisionIsTakenOnce() {
        service.create(1L, 40L, request("change_mind", 1L, 1), null);
        assertThatThrownBy(() -> service.create(1L, 40L, request("change_mind", 1L, 1), null))
                .isInstanceOf(ConflictException.class);

        assertThat(service.approve(1, 1).status()).isEqualTo("approved");
        assertThatThrownBy(() -> service.reject(1, 1, "Không nhận")).isInstanceOf(ConflictException.class);
    }

    @Test
    void anotherCustomersOrderIsNotFoundAndMoreThanBoughtIsRefused() {
        assertThatThrownBy(() -> service.create(2L, 40L, request("change_mind", 1L, 1), null))
                .hasMessageContaining("Không tìm thấy");
        assertThatThrownBy(() -> service.create(1L, 40L, request("change_mind", 1L, 3), null))
                .isInstanceOf(BadRequestException.class);
    }
}
