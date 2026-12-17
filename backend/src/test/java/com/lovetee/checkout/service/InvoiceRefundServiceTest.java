package com.lovetee.checkout.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.lovetee.account.service.AccountDirectory;
import com.lovetee.checkout.dto.InvoiceRefundDtos.AdminRefundView;
import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.entity.InvoiceRefund;
import com.lovetee.checkout.repository.InvoiceRefundRepository;
import com.lovetee.checkout.repository.InvoiceRepository;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.notification.entity.NotificationRefType;
import com.lovetee.notification.entity.NotificationType;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.wallet.bank.BankCatalog;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.ZoneId;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class InvoiceRefundServiceTest {

    private InvoiceRefund slip;
    private InvoiceWalletPayments walletPayments;
    private NotificationService notifications;
    private InvoiceRefundService service;

    @BeforeEach
    void setUp() {
        slip = InvoiceRefund.builder().refundId(7).refundCode("LTHT000007").invoiceId(40L).customerId(1L)
                .amount(new BigDecimal("229000")).method(InvoiceRefund.BANK_TRANSFER).status(InvoiceRefund.PENDING)
                .bankCode("VCB").bankName("Vietcombank").accountNumber("0011223344").accountHolder("NGUYEN TRONG ANH").build();
        InvoiceRefundRepository refunds = mock(InvoiceRefundRepository.class);
        when(refunds.findById(7)).thenAnswer(call -> Optional.of(slip));
        when(refunds.findForUpdate(7)).thenAnswer(call -> Optional.of(slip));
        when(refunds.saveAndFlush(any())).thenAnswer(call -> call.getArgument(0));
        InvoiceRepository invoices = mock(InvoiceRepository.class);
        when(invoices.findById(40L)).thenReturn(Optional.of(Invoice.builder().invoiceId(40L).invoiceCode("INV40").build()));
        CustomerProfileRepository customers = mock(CustomerProfileRepository.class);
        when(customers.findById(1L)).thenReturn(Optional.of(CustomerProfile.builder().customerId(1L).accountId(11)
                .fullName("Nguyễn Trọng Anh").build()));
        AccountDirectory directory = mock(AccountDirectory.class);
        when(directory.displayNames(any())).thenReturn(Map.of(1, "Admin"));
        walletPayments = mock(InvoiceWalletPayments.class);
        notifications = mock(NotificationService.class);
        service = new InvoiceRefundService(refunds, invoices, customers, notifications, directory, walletPayments,
                new BankCatalog(new ObjectMapper()), Clock.system(ZoneId.of("Asia/Ho_Chi_Minh")));
    }

    @Test
    void aPendingBankSlipCarriesTheTransferTextAndAQrOfTheCustomersAccount() {
        AdminRefundView view = service.get(7);

        assertThat(view.transferContent()).isEqualTo("LTHT000007 hoan tien INV40");
        assertThat(view.accountNumber()).isEqualTo("0011223344");
        assertThat(view.qrImageUrl()).contains("0011223344").contains("amount=229000").contains("LTHT000007");
    }

    @Test
    void confirmingTheTransferClosesTheSlipAndTellsTheCustomer() {
        AdminRefundView done = service.complete(1, 7, " FT123 ");

        assertThat(done.status()).isEqualTo(InvoiceRefund.COMPLETED);
        assertThat(done.transferReference()).isEqualTo("FT123");
        assertThat(done.qrImageUrl()).isNull();
        verify(notifications).notify(eq(11), eq(NotificationType.INVOICE_STATUS), contains("229.000"),
                contains("FT123"), eq(NotificationRefType.INVOICE), eq(40L));
    }

    @Test
    void aReferenceAlreadyUsedIsRefusedAndNobodyIsTold() {
        doThrow(new ConflictException("Mã giao dịch đã dùng")).when(walletPayments).requireUnusedReference("FT123");

        assertThatThrownBy(() -> service.complete(1, 7, "FT123")).isInstanceOf(ConflictException.class);
        assertThat(slip.getStatus()).isEqualTo(InvoiceRefund.PENDING);
        verify(notifications, never()).notify(any(), any(), anyString(), anyString(), any(), any());
    }

    @Test
    void aCompletedSlipCannotBeConfirmedTwice() {
        slip.setStatus(InvoiceRefund.COMPLETED);

        assertThatThrownBy(() -> service.complete(1, 7, "FT999")).isInstanceOf(ConflictException.class);
    }
}
