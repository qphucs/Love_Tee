package com.lovetee.voucher.service;

import com.lovetee.common.exception.ConflictException;
import com.lovetee.couple.entity.Couple;
import com.lovetee.couple.repository.CoupleRepository;
import com.lovetee.couple.repository.MilestoneRepository;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.notification.repository.NotificationRepository;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.voucher.entity.CustomerVoucher;
import com.lovetee.voucher.entity.InvoiceVoucher;
import com.lovetee.voucher.entity.Voucher;
import com.lovetee.voucher.repository.CustomerVoucherRepository;
import com.lovetee.voucher.repository.InvoiceVoucherRepository;
import com.lovetee.voucher.repository.VoucherRepository;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

/** Issuing milestone vouchers, consuming vouchers of a new invoice and releasing them when it is cancelled. */
class VoucherServiceTest {

    private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final LocalDateTime NOW = LocalDateTime.of(2026, 10, 7, 12, 0);

    private VoucherRepository voucherRepository;
    private CustomerVoucherRepository customerVoucherRepository;
    private InvoiceVoucherRepository invoiceVoucherRepository;
    private CoupleRepository coupleRepository;
    private VoucherService service;

    @BeforeEach
    void setUp() {
        voucherRepository = mock(VoucherRepository.class);
        customerVoucherRepository = mock(CustomerVoucherRepository.class);
        invoiceVoucherRepository = mock(InvoiceVoucherRepository.class);
        coupleRepository = mock(CoupleRepository.class);
        when(customerVoucherRepository.save(any(CustomerVoucher.class))).thenAnswer(call -> call.getArgument(0));
        service = new VoucherService(voucherRepository, customerVoucherRepository, invoiceVoucherRepository,
                coupleRepository, mock(MilestoneRepository.class), mock(CustomerProfileRepository.class),
                mock(NotificationService.class), mock(NotificationRepository.class), mock(EntityManager.class),
                Clock.fixed(NOW.atZone(VN).toInstant(), VN));
    }

    private static Voucher voucher(int id, boolean isPublic, LocalDateTime endDate) {
        Voucher voucher = new Voucher();
        voucher.setVoucherId(id);
        voucher.setCode(isPublic ? "LOVE10" : "LOVE365");
        voucher.setTitle("Voucher");
        voucher.setDiscountType("percent");
        voucher.setDiscountValue(BigDecimal.TEN);
        voucher.setMaxDiscountAmount(BigDecimal.valueOf(100_000));
        voucher.setMinInvoiceValue(BigDecimal.ZERO);
        voucher.setUsageLimit(0);
        voucher.setUsedCount(3);
        voucher.setIsActive(true);
        voucher.setIsPublic(isPublic);
        voucher.setIsCoupleOnly(!isPublic);
        voucher.setStartDate(NOW.minusDays(30));
        voucher.setEndDate(endDate);
        return voucher;
    }

    private static Couple activeCouple(int id, int owner, int partner) {
        return Couple.builder().coupleId(id).ownerCustomerId(owner).partnerCustomerId(partner).status("active").build();
    }

    // ------------------------------------------------------------------ issue

    @Test
    void milestoneVoucherExpiresAfterItsValidDays() {
        when(voucherRepository.findById(2)).thenReturn(Optional.of(voucher(2, false, NOW.plusDays(400))));
        CustomerVoucher issued = service.issueMilestoneVoucher(10, 5, 2, 3, 30);
        assertThat(issued.getExpiresAt()).isEqualTo(NOW.plusDays(30));
        assertThat(issued.getStatus()).isEqualTo("available");
        assertThat(issued.getCoupleId()).isEqualTo(5);
        assertThat(issued.getMilestoneId()).isEqualTo(3);
    }

    @Test
    void milestoneVoucherNeverOutlivesTheTemplateVoucher() {
        LocalDateTime end = NOW.plusDays(10);
        when(voucherRepository.findById(2)).thenReturn(Optional.of(voucher(2, false, end)));
        assertThat(service.issueMilestoneVoucher(10, 5, 2, 3, 30).getExpiresAt()).isEqualTo(end);
        assertThat(service.issueMilestoneVoucher(10, 5, 2, 3, null).getExpiresAt()).isEqualTo(end);
    }

    @Test
    void switchedOffTemplateVoucherSuspendsTheReward() {
        Voucher off = voucher(2, false, NOW.plusDays(100));
        off.setIsActive(false);
        when(voucherRepository.findById(2)).thenReturn(Optional.of(off));
        assertThatThrownBy(() -> service.issueMilestoneVoucher(10, 5, 2, 3, 30))
                .isInstanceOf(ConflictException.class).hasMessageContaining("tạm ngưng");
    }

    // ------------------------------------------------------------------ consume

    @Test
    void firstUseOfAPublicCodeIsRecordedAsUsed() {
        Voucher love10 = voucher(1, true, NOW.plusDays(30));
        when(voucherRepository.findById(1)).thenReturn(Optional.of(love10));
        when(customerVoucherRepository.findOwnedOfVoucher(10, null, 1)).thenReturn(List.of());
        when(coupleRepository.findActiveCoupleOfCustomer(10)).thenReturn(Optional.empty());

        service.consume(10, 99, BigDecimal.valueOf(500_000), BigDecimal.valueOf(30_000),
                List.of(new AppliedVoucher(1, null, "LOVE10", "percent", BigDecimal.valueOf(50_000))));

        ArgumentCaptor<CustomerVoucher> saved = ArgumentCaptor.forClass(CustomerVoucher.class);
        verify(customerVoucherRepository).save(saved.capture());
        assertThat(saved.getValue().getStatus()).isEqualTo("used");
        assertThat(saved.getValue().getAssignedAt()).isEqualTo(saved.getValue().getUsedAt());
        assertThat(saved.getValue().isCreatedAtUse()).isTrue();
        assertThat(love10.getUsedCount()).isEqualTo(4);
        verify(invoiceVoucherRepository).save(any(InvoiceVoucher.class));
    }

    @Test
    void partnerUsingTheCoupleVoucherKeepsTheOriginalOwner() {
        Voucher love365 = voucher(2, false, NOW.plusDays(300));
        CustomerVoucher shared = new CustomerVoucher();
        shared.setCustomerVoucherId(7);
        shared.setCustomerId(10);
        shared.setCoupleId(5);
        shared.setVoucher(love365);
        shared.setMilestoneId(3);
        shared.setStatus("available");
        shared.setAssignedAt(NOW.minusDays(2));
        shared.setExpiresAt(NOW.plusDays(28));
        when(voucherRepository.findById(2)).thenReturn(Optional.of(love365));
        when(coupleRepository.findActiveCoupleOfCustomer(11)).thenReturn(Optional.of(activeCouple(5, 10, 11)));
        when(customerVoucherRepository.findOwnedOfVoucher(11, 5, 2)).thenReturn(List.of(shared));

        service.consume(11, 99, BigDecimal.valueOf(600_000), BigDecimal.valueOf(30_000),
                List.of(new AppliedVoucher(2, 7, "LOVE365", "percent", BigDecimal.valueOf(60_000))));

        assertThat(shared.getStatus()).isEqualTo("used");
        assertThat(shared.getCustomerId()).isEqualTo(10);
        assertThat(shared.getUsedAt()).isEqualTo(NOW);
        assertThat(love365.getUsedCount()).isEqualTo(4);
    }

    @Test
    void voucherAlreadyUsedByTheOtherMemberIsRefused() {
        Voucher love365 = voucher(2, false, NOW.plusDays(300));
        CustomerVoucher used = new CustomerVoucher();
        used.setCustomerVoucherId(7);
        used.setCustomerId(10);
        used.setCoupleId(5);
        used.setVoucher(love365);
        used.setStatus("used");
        when(voucherRepository.findById(2)).thenReturn(Optional.of(love365));
        when(coupleRepository.findActiveCoupleOfCustomer(11)).thenReturn(Optional.of(activeCouple(5, 10, 11)));
        when(customerVoucherRepository.findOwnedOfVoucher(11, 5, 2)).thenReturn(List.of(used));

        assertThatThrownBy(() -> service.consume(11, 99, BigDecimal.valueOf(600_000), BigDecimal.valueOf(30_000),
                List.of(new AppliedVoucher(2, 7, "LOVE365", "percent", BigDecimal.valueOf(60_000)))))
                .isInstanceOf(ConflictException.class);
        verify(invoiceVoucherRepository, never()).save(any());
    }

    // ------------------------------------------------------------------ release

    private InvoiceVoucher usage(Voucher voucher, CustomerVoucher record) {
        InvoiceVoucher usage = new InvoiceVoucher();
        usage.setInvoiceId(99);
        usage.setVoucher(voucher);
        usage.setCustomerVoucher(record);
        usage.setDiscountAmount(BigDecimal.valueOf(60_000));
        return usage;
    }

    private static CustomerVoucher used(Integer milestoneId, Integer coupleId, LocalDateTime assignedAt,
                                        LocalDateTime usedAt, LocalDateTime expiresAt) {
        CustomerVoucher record = new CustomerVoucher();
        record.setCustomerVoucherId(7);
        record.setCustomerId(10);
        record.setCoupleId(coupleId);
        record.setMilestoneId(milestoneId);
        record.setStatus("used");
        record.setAssignedAt(assignedAt);
        record.setUsedAt(usedAt);
        record.setExpiresAt(expiresAt);
        return record;
    }

    @Test
    void cancelledInvoiceGivesTheIssuedVoucherBack() {
        Voucher love365 = voucher(2, false, NOW.plusDays(300));
        CustomerVoucher record = used(3, 5, NOW.minusDays(5), NOW.minusDays(1), NOW.plusDays(20));
        when(invoiceVoucherRepository.findByInvoiceId(99)).thenReturn(List.of(usage(love365, record)));
        when(coupleRepository.findById(5)).thenReturn(Optional.of(activeCouple(5, 10, 11)));

        service.releaseVouchersOfInvoice(99);

        assertThat(record.getStatus()).isEqualTo("available");
        assertThat(record.getUsedAt()).isNull();
        assertThat(love365.getUsedCount()).isEqualTo(2);
    }

    @Test
    void publicCodeRecordIsCancelledSoTheCodeCanBeUsedAgain() {
        Voucher love10 = voucher(1, true, NOW.plusDays(30));
        LocalDateTime usedAt = NOW.minusHours(3);
        CustomerVoucher record = used(null, null, usedAt, usedAt, null);
        when(invoiceVoucherRepository.findByInvoiceId(99)).thenReturn(List.of(usage(love10, record)));

        service.releaseVouchersOfInvoice(99);

        assertThat(record.getStatus()).isEqualTo("cancelled");
        assertThat(love10.getUsedCount()).isEqualTo(2);
    }

    @Test
    void voucherPastItsDateBecomesExpiredAndCountNeverGoesNegative() {
        Voucher love365 = voucher(2, false, NOW.plusDays(300));
        love365.setUsedCount(0);
        CustomerVoucher record = used(3, 5, NOW.minusDays(40), NOW.minusDays(20), NOW.minusDays(10));
        when(invoiceVoucherRepository.findByInvoiceId(99)).thenReturn(List.of(usage(love365, record)));
        when(coupleRepository.findById(5)).thenReturn(Optional.of(activeCouple(5, 10, 11)));

        service.releaseVouchersOfInvoice(99);

        assertThat(record.getStatus()).isEqualTo("expired");
        assertThat(love365.getUsedCount()).isZero();
    }

    @Test
    void voucherOfACoupleThatBrokeUpIsCancelled() {
        Voucher love365 = voucher(2, false, NOW.plusDays(300));
        CustomerVoucher record = used(3, 5, NOW.minusDays(5), NOW.minusDays(1), NOW.plusDays(20));
        when(invoiceVoucherRepository.findByInvoiceId(99)).thenReturn(List.of(usage(love365, record)));
        Couple archived = activeCouple(5, 10, 11);
        archived.setStatus("archived");
        when(coupleRepository.findById(eq(5))).thenReturn(Optional.of(archived));

        service.releaseVouchersOfInvoice(99);

        assertThat(record.getStatus()).isEqualTo("cancelled");
    }
}
