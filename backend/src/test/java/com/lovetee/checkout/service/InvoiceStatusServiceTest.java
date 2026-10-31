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
import com.lovetee.voucher.service.VoucherService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.wallet.entity.CustomerBankAccount;
import com.lovetee.wallet.service.BankAccountService;
import com.lovetee.wallet.service.InMemoryWallet;

import java.math.BigDecimal;
import java.time.Clock;
import java.util.Optional;

import static org.assertj.core.api.Assertions.tuple;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Shop status changes: cancel restores stock and vouchers, shipping needs a tracking code, only the admin refunds. */
class InvoiceStatusServiceTest {

    private InMemoryStock stock;
    private InvoiceHistoryRepository historyRepository;
    private VoucherService voucherService;
    private InvoiceStatusService service;

    @BeforeEach
    void setUp() {
        stock = new InMemoryStock().stock(5, 10);
        historyRepository = mock(InvoiceHistoryRepository.class);
        voucherService = mock(VoucherService.class);
        InvoiceRepository invoiceRepository = mock(InvoiceRepository.class);
        when(invoiceRepository.save(any(Invoice.class))).thenAnswer(call -> call.getArgument(0));
        Clock clock = Clock.fixed(InMemoryStock.NOW.atZone(InMemoryStock.VN).toInstant(), InMemoryStock.VN);
        wallet = new InMemoryWallet(clock).open(7L, 250_000);
        CustomerProfileRepository customers = mock(CustomerProfileRepository.class);
        when(customers.findById(7L)).thenReturn(Optional.of(CustomerProfile.builder().customerId(7L).accountId(70).build()));
        when(customers.findById(8L)).thenReturn(Optional.of(CustomerProfile.builder().customerId(8L).build())); // walk-in
        banks = mock(BankAccountService.class);
        walletPayments = new InvoiceWalletPayments(wallet.service, banks, customers, clock);
        service = new InvoiceStatusService(invoiceRepository, historyRepository,
                new InvoiceStockService(stock.service), customers,
                mock(NotificationService.class), voucherService, walletPayments,
                mock(com.lovetee.pos.repository.PosReturnRepository.class), clock);
    }

    private InMemoryWallet wallet;
    private BankAccountService banks;
    private InvoiceWalletPayments walletPayments;

    /** Customer 7 orders 500.000: 200.000 from the wallet now, the rest cash on delivery. */
    private Invoice paidPartlyByWallet(String status) {
        Invoice invoice = online(status);
        invoice.setCustomerId(7L);
        walletPayments.addPayments(invoice, 7L, BigDecimal.valueOf(200_000), "cod");
        walletPayments.chargeWallet(invoice, null);
        return invoice;
    }

    @Test
    void aWalletPartIsPaidAtOnceAndTheRestStaysPending() {
        Invoice invoice = paidPartlyByWallet("pending");

        assertThat(invoice.getPaymentStatus()).isEqualTo("partial");
        assertThat(invoice.getTransactions()).extracting(PaymentTransaction::getPaymentMethod, PaymentTransaction::getStatus)
                .containsExactly(tuple("wallet", "success"), tuple("cod", "pending"));
        assertThat(invoice.getTransactions().get(1).getAmount()).isEqualByComparingTo("300000");
        assertThat(wallet.balance(7L)).isEqualByComparingTo("50000");
        assertThat(wallet.ledger.get(wallet.ledger.size() - 1).getReferenceId()).isEqualTo(40);
    }

    @Test
    void notEnoughInTheWalletOrMoreThanTheTotalIsRefusedClearly() {
        Invoice invoice = online("pending");
        invoice.setCustomerId(7L);
        assertThatThrownBy(() -> walletPayments.addPayments(invoice, 7L, BigDecimal.valueOf(300_000), "cod"))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("Số dư ví không đủ");
        assertThatThrownBy(() -> walletPayments.addPayments(invoice, 7L, BigDecimal.valueOf(600_000), "cod"))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("vượt quá tổng đơn");
        assertThat(invoice.getTransactions()).isEmpty();
    }

    @Test
    void cancellingGivesTheWalletPartBack() {
        Invoice invoice = paidPartlyByWallet("pending");

        service.changeStatusByShop(invoice, change("cancelled", "Hết hàng"), 9, false);

        assertThat(wallet.balance(7L)).isEqualByComparingTo("250000");
        assertThat(wallet.count("payment_reversal")).isEqualTo(1);
        assertThat(invoice.getTransactions().get(0).getStatus()).isEqualTo("refunded");
        assertThat(invoice.getPaymentStatus()).isEqualTo("refunded");
        ArgumentCaptor<InvoiceHistory> history = ArgumentCaptor.forClass(InvoiceHistory.class);
        verify(historyRepository).save(history.capture());
        assertThat(history.getValue().getNote()).startsWith("Hết hàng").contains("200.000").contains("Ví LoveTee");
        assertThat(wallet.invariantViolations()).isEmpty();
    }

    @Test
    void refundIntoTheWalletGivesBackEverythingPaid() {
        Invoice invoice = paidPartlyByWallet("completed");
        invoice.getTransactions().get(1).setStatus("success"); // COD collected on delivery

        service.changeStatusByShop(invoice, new InvoiceStatusService.ShopChange("refunded", "Hàng lỗi", null, null,
                new InvoiceWalletPayments.RefundInstruction("wallet", null, null)), 1, true);

        assertThat(wallet.balance(7L)).isEqualByComparingTo("550000");
        assertThat(wallet.count("refund_in")).isEqualTo(1);
        assertThat(invoice.getPaymentStatus()).isEqualTo("refunded");
        assertThat(wallet.invariantViolations()).isEmpty();
    }

    @Test
    void refundByTransferNeedsAVerifiedAccountAndTheReferenceAndReturnsTheWalletPartToTheWallet() {
        Invoice invoice = paidPartlyByWallet("completed");
        invoice.getTransactions().get(1).setStatus("success");
        when(banks.verifiedAccount(7L, 3)).thenReturn(CustomerBankAccount.builder().bankAccountId(3).bankName("Vietcombank")
                .accountNumber("0123456789").status("verified").build());

        assertThatThrownBy(() -> service.changeStatusByShop(invoice, new InvoiceStatusService.ShopChange("refunded", "Hàng lỗi",
                null, null, new InvoiceWalletPayments.RefundInstruction("bank_transfer", 3, " ")), 1, true))
                .isInstanceOf(BadRequestException.class);

        assertThat(wallet.count("refund_in")).isZero(); // refused before any money moved
        service.changeStatusByShop(invoice, new InvoiceStatusService.ShopChange("refunded", "Hàng lỗi", null, null,
                new InvoiceWalletPayments.RefundInstruction("bank_transfer", 3, "FT999")), 1, true);

        ArgumentCaptor<InvoiceHistory> history = ArgumentCaptor.forClass(InvoiceHistory.class);
        verify(historyRepository).save(history.capture());
        assertThat(history.getValue().getNote()).contains("300.000").contains("****6789").contains("FT999");
        assertThat(wallet.count("refund_in")).isEqualTo(1); // the 200.000 paid from the wallet
    }

    @Test
    void aWalkInCustomerHasNoWalletToRefundInto() {
        Invoice invoice = online("completed");
        invoice.setCustomerId(8L);
        invoice.addTransaction(PaymentTransaction.builder().paymentMethod("cod").amount(BigDecimal.valueOf(500_000)).status("success").build());
        assertThatThrownBy(() -> service.changeStatusByShop(invoice, new InvoiceStatusService.ShopChange("refunded", "Hàng lỗi",
                null, null, new InvoiceWalletPayments.RefundInstruction("wallet", null, null)), 1, true))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("không có Ví");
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
        assertThat(stock.quantity(5)).isEqualTo(8);

        service.changeStatusByShop(invoice, change("cancelled", "Khách đổi ý"), 9, false);

        assertThat(invoice.getInvoiceStatus()).isEqualTo("cancelled");
        assertThat(stock.quantity(5)).isEqualTo(10);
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
    void shippingNeedsACarrierAndGeneratesTheTrackingCode() {
        Invoice invoice = online("processing");
        assertThatThrownBy(() -> service.changeStatusByShop(invoice, change("shipping", null), 9, false))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("chọn đơn vị vận chuyển");

        // a tracking code sent by the client is ignored
        service.changeStatusByShop(invoice, new InvoiceStatusService.ShopChange("shipping", null, "GHN", "MYCODE"), 9, false);
        assertThat(invoice.getCarrierName()).isEqualTo("Giao Hàng Nhanh");
        assertThat(invoice.getTrackingCode()).matches("GHN\\d{6}000040").isNotEqualTo("MYCODE");
        assertThat(invoice.getShippingStatus()).isEqualTo("shipping");
    }

    @Test
    void anUnknownCarrierIsRefusedAndNothingChanges() {
        Invoice invoice = online("processing");
        assertThatThrownBy(() -> service.changeStatusByShop(invoice,
                new InvoiceStatusService.ShopChange("shipping", null, "Shipper tự do", null), 9, false))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("không hợp lệ");
        assertThat(invoice.getInvoiceStatus()).isEqualTo("processing");
        assertThat(invoice.getTrackingCode()).isNull();
    }

    @Test
    void theCarrierCanBeGivenByNameToo() {
        Invoice invoice = online("processing");
        service.changeStatusByShop(invoice, new InvoiceStatusService.ShopChange("shipping", null, "viettel post", null), 9, false);
        assertThat(invoice.getCarrierName()).isEqualTo("Viettel Post");
        assertThat(invoice.getTrackingCode()).startsWith("VTP");
    }

    @Test
    void stepsCannotBeSkipped() {
        assertThatThrownBy(() -> service.changeStatusByShop(online("pending"), change("completed", null), 9, false))
                .isInstanceOf(ConflictException.class);
    }

    /** Revenue counts completed and paid invoices only: completing a COD order must make it paid. */
    @Test
    void completingACodOrderCollectsTheCashAndMarksItPaid() {
        Invoice invoice = online("shipping");
        invoice.addTransaction(PaymentTransaction.builder().paymentMethod("cod").amount(BigDecimal.valueOf(500_000)).status("pending").build());
        invoice.setPaymentStatus("unpaid");

        service.changeStatusByShop(invoice, change("completed", null), 9, false);

        assertThat(invoice.getInvoiceStatus()).isEqualTo("completed");
        assertThat(invoice.getCompletedAt()).as("revenue date").isEqualTo(InMemoryStock.NOW);
        assertThat(invoice.getPaymentStatus()).isEqualTo("paid");
        assertThat(invoice.getTransactions().get(0).getStatus()).isEqualTo("success");
        assertThat(invoice.getTransactions().get(0).getPaidAt()).isNotNull();
    }

    @Test
    void completingAnOrderPaidPartlyByWalletAndPartlyCodMarksItPaid() {
        Invoice invoice = paidPartlyByWallet("shipping");

        service.changeStatusByShop(invoice, change("completed", null), 9, false);

        assertThat(invoice.getPaymentStatus()).isEqualTo("paid");
        assertThat(invoice.getTransactions()).extracting(PaymentTransaction::getStatus).containsOnly("success");
    }

    @Test
    void refundingADeliveredOrderPutsItsGoodsBackInStock() {
        Invoice invoice = online("pending");
        invoice.addTransaction(PaymentTransaction.builder().paymentMethod("cod").amount(BigDecimal.valueOf(500_000)).status("pending").build());
        service.changeStatusByShop(invoice, change("confirmed", null), 9, false);
        service.changeStatusByShop(invoice, change("processing", null), 9, false);
        service.changeStatusByShop(invoice, new InvoiceStatusService.ShopChange("shipping", null, "GHN", null), 9, false);
        service.changeStatusByShop(invoice, change("completed", null), 9, false);
        assertThat(stock.quantity(5)).isEqualTo(8);

        service.changeStatusByShop(invoice, change("refunded", "Áo lỗi đường may"), 1, true);

        assertThat(invoice.getInvoiceStatus()).isEqualTo("refunded");
        assertThat(stock.quantity(5)).isEqualTo(10);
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
