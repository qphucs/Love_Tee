package com.lovetee.custom.service;

import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.repository.InvoiceRepository;
import com.lovetee.common.util.MoneyFormat;
import com.lovetee.custom.entity.CustomRequest;
import com.lovetee.custom.entity.CustomRequestHistory;
import com.lovetee.custom.entity.CustomRequestStatus;
import com.lovetee.custom.repository.CustomRequestHistoryRepository;
import com.lovetee.custom.repository.CustomRequestRepository;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.notification.entity.NotificationRefType;
import com.lovetee.notification.entity.NotificationType;
import com.lovetee.notification.service.NotificationService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;

/**
 * The single place where a custom request changes status. In the caller's transaction it
 * 1) updates status and updated_at, 2) writes custom_request_histories, 3) sends the notifications of rule 3.8.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class CustomRequestWorkflow {

    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final int NOTE_MAX = 1000;

    private final CustomRequestRepository customRequestRepository;
    private final CustomRequestHistoryRepository historyRepository;
    private final InvoiceRepository invoiceRepository;
    private final CustomerProfileRepository customerProfileRepository;
    private final NotificationService notificationService;

    /** Facts for CustomRequestStatusPolicy (current invoice status, quote deadline, now). */
    public CustomRequestStatusPolicy.Context contextOf(CustomRequest request) {
        String invoiceStatus = request.getInvoiceId() == null ? null
                : invoiceRepository.findById(request.getInvoiceId()).map(Invoice::getInvoiceStatus).orElse(null);
        return new CustomRequestStatusPolicy.Context(request.getStatus(), invoiceStatus, request.getQuoteExpiresAt(),
                LocalDateTime.now());
    }

    /**
     * Moves the request to {@code to} (or records an event when from == to), writes the history row and
     * notifies. {@code from} is null for a new request. actorAccountId null = system.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void record(CustomRequest request, CustomRequestStatus from, CustomRequestStatus to,
                       Integer actorAccountId, String note) {
        request.setStatus(to);
        request.setUpdatedAt(LocalDateTime.now());
        customRequestRepository.save(request);

        historyRepository.save(CustomRequestHistory.builder()
                .customRequestId(request.getCustomRequestId())
                .statusFrom(from == null ? null : from.getCode())
                .statusTo(to.getCode())
                .changedByAccountId(actorAccountId)
                .note(truncate(note))
                .build());

        notifyChange(request, from, to, note);
        log.info("Custom request {} status {} -> {} by account {}", request.getRequestCode(),
                from == null ? "(new)" : from.getCode(), to.getCode(), actorAccountId == null ? "system" : actorAccountId);
    }

    /** History row for an event that keeps the status (e.g. the customer placed an invoice). */
    @Transactional(propagation = Propagation.MANDATORY)
    public void recordEvent(CustomRequest request, Integer actorAccountId, String note) {
        request.setUpdatedAt(LocalDateTime.now());
        customRequestRepository.save(request);
        historyRepository.save(CustomRequestHistory.builder()
                .customRequestId(request.getCustomRequestId())
                .statusFrom(request.getStatus().getCode())
                .statusTo(request.getStatus().getCode())
                .changedByAccountId(actorAccountId)
                .note(truncate(note))
                .build());
    }

    private void notifyChange(CustomRequest request, CustomRequestStatus from, CustomRequestStatus to, String note) {
        String code = request.getRequestCode();
        Long refId = request.getCustomRequestId();
        switch (to) {
            case SUBMITTED -> {
                if (from == null) {
                    notifyStaff(NotificationType.CUSTOM_SUBMITTED, "Yêu cầu custom mới " + code,
                            productLine(request), refId);
                } else if (from == CustomRequestStatus.REVISION_REQUIRED || from == CustomRequestStatus.EXPIRED) {
                    notifyStaff(NotificationType.CUSTOM_RESUBMITTED, "Khách đã gửi lại yêu cầu " + code,
                            "Lần chỉnh sửa thứ " + request.getRevisionCount() + " · " + productLine(request), refId);
                }
            }
            case APPROVED -> notifyCustomer(request, NotificationType.CUSTOM_APPROVED,
                    "Yêu cầu " + code + " đã được duyệt — đặt hàng trước "
                            + (request.getQuoteExpiresAt() != null ? request.getQuoteExpiresAt().format(DATE) : ""),
                    "Phí custom đã chốt: " + MoneyFormat.vnd(request.getExtraFee()));
            case REVISION_REQUIRED -> notifyCustomer(request, NotificationType.CUSTOM_REVISION_REQUIRED,
                    "Yêu cầu " + code + " cần chỉnh sửa", request.getStaffNote());
            case REJECTED -> notifyCustomer(request, NotificationType.CUSTOM_REJECTED,
                    "Yêu cầu " + code + " không được duyệt", request.getStaffNote());
            case PRINTING -> notifyCustomer(request, NotificationType.CUSTOM_PRINTING,
                    "Áo custom " + code + " đang được in", null);
            case COMPLETED -> notifyCustomer(request, NotificationType.CUSTOM_COMPLETED,
                    "Áo custom " + code + " đã hoàn thành", null);
            case EXPIRED -> notifyCustomer(request, NotificationType.CUSTOM_EXPIRED,
                    "Báo giá của yêu cầu " + code + " đã hết hạn", "Gửi lại yêu cầu để shop duyệt lại");
            case CANCELLED -> {
                if (from == CustomRequestStatus.APPROVED) {
                    notifyStaff(NotificationType.CUSTOM_CANCELLED, "Khách đã hủy yêu cầu đã duyệt " + code, note, refId);
                }
            }
            default -> {
                // reviewing: no notification
            }
        }
    }

    private void notifyCustomer(CustomRequest request, NotificationType type, String title, String content) {
        customerProfileRepository.findById(request.getCustomerId())
                .map(CustomerProfile::getAccountId)
                .ifPresent(accountId -> notificationService.notify(accountId, type, title, content,
                        NotificationRefType.CUSTOM_REQUEST, request.getCustomRequestId()));
    }

    private void notifyStaff(NotificationType type, String title, String content, Long refId) {
        notificationService.notifyStaff(type, title, content, NotificationRefType.CUSTOM_REQUEST, refId);
    }

    private static String productLine(CustomRequest request) {
        String productName = request.getProduct() != null ? request.getProduct().getProductName() : "Sản phẩm";
        return productName + " · " + request.getItems().size() + " áo";
    }

    private static String truncate(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.length() <= NOTE_MAX ? trimmed : trimmed.substring(0, NOTE_MAX);
    }
}
