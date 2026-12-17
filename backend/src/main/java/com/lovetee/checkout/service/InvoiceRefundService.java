package com.lovetee.checkout.service;

import com.lovetee.account.service.AccountDirectory;
import com.lovetee.checkout.dto.InvoiceRefundDtos.AdminRefundView;
import com.lovetee.checkout.dto.InvoiceRefundDtos.RefundView;
import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.entity.InvoiceRefund;
import com.lovetee.checkout.repository.InvoiceRefundRepository;
import com.lovetee.checkout.repository.InvoiceRepository;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.Masking;
import com.lovetee.common.util.MoneyFormat;
import com.lovetee.common.util.Paging;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.notification.entity.NotificationRefType;
import com.lovetee.notification.entity.NotificationType;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.shop.StoreBankAccount;
import com.lovetee.wallet.bank.BankCatalog;
import com.lovetee.wallet.gateway.VietQrLinks;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Refund slips of online orders. A bank refund waits ("Chờ chuyển khoản") until the admin has transferred the money by
 * hand and enters the bank's reference: a reference proves one transfer and is used once. The customer is told.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class InvoiceRefundService {

    private final InvoiceRefundRepository refundRepository;
    private final InvoiceRepository invoiceRepository;
    private final CustomerProfileRepository customerProfileRepository;
    private final NotificationService notificationService;
    private final AccountDirectory accountDirectory;
    private final InvoiceWalletPayments walletPayments;
    private final BankCatalog bankCatalog;
    private final Clock clock;

    @Transactional(readOnly = true)
    public List<RefundView> ofInvoice(Long invoiceId) {
        return refundRepository.findByInvoiceIdOrderByRefundIdAsc(invoiceId).stream().map(InvoiceRefundService::view).toList();
    }

    @Transactional(readOnly = true)
    public PageResponse<AdminRefundView> search(String status, int page, int size) {
        Page<InvoiceRefund> rows = refundRepository.search(status == null || status.isBlank() ? null : status,
                Paging.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt", "refundId")));
        Map<Long, String> codes = invoiceRepository.findAllById(rows.getContent().stream().map(InvoiceRefund::getInvoiceId)
                .distinct().toList()).stream().collect(Collectors.toMap(Invoice::getInvoiceId, Invoice::getInvoiceCode));
        Map<Long, CustomerProfile> customers = customerProfileRepository.findAllById(rows.getContent().stream()
                        .map(InvoiceRefund::getCustomerId).filter(Objects::nonNull).distinct().toList()).stream()
                .collect(Collectors.toMap(CustomerProfile::getCustomerId, Function.identity()));
        Map<Integer, String> names = accountDirectory.displayNames(rows.getContent().stream()
                .map(InvoiceRefund::getProcessedByAccountId).filter(Objects::nonNull).distinct().toList());
        return PageResponse.from(rows, row -> adminView(row, codes.get(row.getInvoiceId()), customers.get(row.getCustomerId()),
                row.getProcessedByAccountId() == null ? null : names.get(row.getProcessedByAccountId())));
    }

    /** One slip with everything the admin needs to transfer it (opened from a return request). */
    @Transactional(readOnly = true)
    public AdminRefundView get(Integer refundId) {
        InvoiceRefund refund = refundRepository.findById(refundId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phiếu hoàn #" + refundId));
        String invoiceCode = invoiceRepository.findById(refund.getInvoiceId()).map(Invoice::getInvoiceCode).orElse(null);
        CustomerProfile customer = refund.getCustomerId() == null ? null
                : customerProfileRepository.findById(refund.getCustomerId()).orElse(null);
        String processedBy = refund.getProcessedByAccountId() == null ? null
                : accountDirectory.displayNames(List.of(refund.getProcessedByAccountId())).get(refund.getProcessedByAccountId());
        return adminView(refund, invoiceCode, customer, processedBy);
    }

    @Transactional(readOnly = true)
    public long countPending() {
        return refundRepository.countByStatus(InvoiceRefund.PENDING);
    }

    /** The shop transferred the money of a pending bank refund: transferReference = the bank's code, used once. */
    public AdminRefundView complete(Integer adminAccountId, Integer refundId, String transferReference) {
        InvoiceRefund refund = refundRepository.findForUpdate(refundId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phiếu hoàn #" + refundId));
        if (!InvoiceRefund.PENDING.equals(refund.getStatus())) {
            throw new ConflictException("Phiếu " + refund.getRefundCode() + " đã hoàn tất");
        }
        String reference = transferReference.trim();
        walletPayments.requireUnusedReference(reference);
        refund.setTransferReference(reference);
        refund.setStatus(InvoiceRefund.COMPLETED);
        refund.setProcessedByAccountId(adminAccountId);
        refund.setCompletedAt(LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS));
        refundRepository.saveAndFlush(refund);
        Invoice invoice = invoiceRepository.findById(refund.getInvoiceId()).orElseThrow();
        CustomerProfile customer = refund.getCustomerId() == null ? null
                : customerProfileRepository.findById(refund.getCustomerId()).orElse(null);
        if (customer != null && customer.getAccountId() != null) {
            notificationService.notify(customer.getAccountId(), NotificationType.INVOICE_STATUS,
                    "Đã hoàn " + MoneyFormat.vnd(refund.getAmount()) + " về tài khoản ngân hàng",
                    "Đơn " + invoice.getInvoiceCode() + ": shop đã chuyển " + MoneyFormat.vnd(refund.getAmount()) + " về "
                            + refund.getBankName() + " " + Masking.accountNumber(refund.getAccountNumber())
                            + ", mã giao dịch " + reference + ".",
                    NotificationRefType.INVOICE, invoice.getInvoiceId());
        }
        log.info("Admin {} completed refund {} of invoice {} ({})", adminAccountId, refund.getRefundCode(),
                invoice.getInvoiceCode(), reference);
        String processedBy = accountDirectory.displayNames(List.of(adminAccountId)).get(adminAccountId);
        return adminView(refund, invoice.getInvoiceCode(), customer, processedBy);
    }

    static String methodLabel(String method) {
        return InvoiceRefund.WALLET.equals(method) ? "Ví LoveTee" : "Chuyển khoản ngân hàng";
    }

    static String statusLabel(String status) {
        return InvoiceRefund.PENDING.equals(status) ? "Chờ shop chuyển khoản" : "Đã hoàn";
    }

    private static RefundView view(InvoiceRefund r) {
        return new RefundView(r.getRefundId(), r.getRefundCode(), r.getAmount(), r.getMethod(), methodLabel(r.getMethod()),
                r.getStatus(), statusLabel(r.getStatus()), r.getBankName(),
                r.getAccountNumber() == null ? null : Masking.accountNumber(r.getAccountNumber()),
                r.getTransferReference(), r.getReason(), r.getCreatedAt(), r.getCompletedAt());
    }

    /** What the shop writes in the transfer: slip + order code, ASCII so every banking app keeps it. */
    static String transferContent(InvoiceRefund refund, String invoiceCode) {
        return refund.getRefundCode() + " hoan tien " + (invoiceCode == null ? "" : invoiceCode);
    }

    private AdminRefundView adminView(InvoiceRefund r, String invoiceCode, CustomerProfile customer, String processedBy) {
        boolean bank = InvoiceRefund.BANK_TRANSFER.equals(r.getMethod()) && r.getAccountNumber() != null;
        String content = bank ? transferContent(r, invoiceCode).trim() : null;
        String qr = bank && InvoiceRefund.PENDING.equals(r.getStatus()) && r.getBankCode() != null
                ? VietQrLinks.imageUrl(bankCatalog, new StoreBankAccount(r.getBankCode(), r.getBankName(), r.getAccountNumber(),
                        r.getAccountHolder()), r.getAmount(), content)
                : null;
        return new AdminRefundView(r.getRefundId(), r.getRefundCode(), r.getInvoiceId(), invoiceCode, r.getCustomerId(),
                customer == null ? null : customer.getCustomerCode(), customer == null ? null : customer.getFullName(),
                customer == null ? null : customer.getPhone(), r.getAmount(), r.getMethod(), r.getStatus(),
                statusLabel(r.getStatus()), r.getBankCode(), r.getBankName(), r.getAccountNumber(), r.getAccountHolder(),
                r.getTransferReference(), r.getReason(), processedBy, r.getCreatedAt(), r.getCompletedAt(), content, qr);
    }
}
