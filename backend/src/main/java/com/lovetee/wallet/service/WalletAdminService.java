package com.lovetee.wallet.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.util.MoneyFormat;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.notification.entity.NotificationRefType;
import com.lovetee.notification.entity.NotificationType;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.wallet.dto.WalletDtos.AdjustRequest;
import com.lovetee.wallet.dto.WalletDtos.CustomerWalletView;
import com.lovetee.wallet.dto.WalletDtos.ResolveTopupRequest;
import com.lovetee.wallet.dto.WalletDtos.ResolveTransferRequest;
import com.lovetee.wallet.entity.PaymentWebhookEvent;
import com.lovetee.wallet.repository.PaymentWebhookEventRepository;
import com.lovetee.wallet.entity.WalletTopup;
import com.lovetee.wallet.entity.WalletTransactionType;
import com.lovetee.wallet.repository.WalletTopupRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;

/**
 * Admin-only corrections of a wallet: "Điều chỉnh" (a signed amount with a mandatory reason) and the handling of a
 * top-up whose transferred amount differed from the order. Everything goes through WalletService (ledger row).
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class WalletAdminService {

    private final WalletService walletService;
    private final WalletQueryService queryService;
    private final WalletTopupRepository topupRepository;
    private final PaymentWebhookEventRepository eventRepository;
    private final CustomerProfileRepository customerProfileRepository;
    private final NotificationService notificationService;
    private final Clock clock;

    public CustomerWalletView adjust(Integer adminAccountId, Long customerId, AdjustRequest request) {
        CustomerProfile customer = customerProfileRepository.findById(customerId)
                .filter(profile -> profile.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy khách hàng #" + customerId));
        if (customer.getAccountId() == null) {
            throw new BadRequestException("Khách tại quầy không có tài khoản online nên không có ví");
        }
        if (request.getAmount() == null || request.getAmount().signum() == 0) {
            throw new BadRequestException("Số tiền điều chỉnh phải khác 0");
        }
        String reason = request.getReason().trim();
        WalletService.Entry entry = new WalletService.Entry(WalletTransactionType.ADMIN_ADJUST, request.getAmount().abs(),
                null, "Điều chỉnh: " + reason, adminAccountId);
        if (request.getAmount().signum() > 0) {
            walletService.credit(customerId, entry);
        } else {
            walletService.debit(customerId, entry);
        }
        notificationService.notify(customer.getAccountId(), NotificationType.WALLET,
                "Ví LoveTee được điều chỉnh " + (request.getAmount().signum() > 0 ? "+" : "-") + MoneyFormat.vnd(request.getAmount().abs()),
                reason, null, null);
        log.info("Admin {} adjusted wallet of customer {} by {} ({})", adminAccountId, customerId, request.getAmount(), reason);
        return queryService.customerWallet(customerId);
    }

    /**
     * A "mismatch" top-up (the customer transferred another amount): credit = the amount really received goes into the
     * wallet (the order becomes completed); close = the shop gave the money back outside LoveTee (cancelled).
     * Either way the note and the admin are recorded and the customer is told.
     */
    public void resolveTopup(Integer adminAccountId, Integer topupId, ResolveTopupRequest request) {
        WalletTopup topup = topupRepository.findForUpdate(topupId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy lệnh nạp #" + topupId));
        if (!WalletTopup.MISMATCH.equals(topup.getStatus())) {
            throw new ConflictException("Chỉ xử lý được lệnh nạp đang \"" + WalletLabels.topup(WalletTopup.MISMATCH) + "\"");
        }
        String note = request.getNote().trim();
        LocalDateTime now = LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
        topup.setAdminNote(note);
        topup.setProcessedByAccountId(adminAccountId);
        String title;
        String content;
        if ("credit".equals(request.getAction())) {
            topup.setStatus(WalletTopup.COMPLETED);
            topup.setCompletedAt(now);
            walletService.credit(topup.getCustomerId(), new WalletService.Entry(WalletTransactionType.TOPUP,
                    topup.getReceivedAmount(), topupId, "Nạp tiền " + topup.getTopupCode() + " (số tiền thực nhận, shop xác nhận)",
                    adminAccountId));
            title = "Đã cộng " + MoneyFormat.vnd(topup.getReceivedAmount()) + " vào Ví LoveTee";
            content = "Shop đã kiểm tra lệnh nạp " + topup.getTopupCode() + " và cộng số tiền thực nhận. " + note;
        } else {
            topup.setStatus(WalletTopup.CANCELLED);
            title = "Lệnh nạp " + topup.getTopupCode() + " đã được shop xử lý";
            content = note;
        }
        topupRepository.save(topup);
        customerProfileRepository.findById(topup.getCustomerId()).ifPresent(profile -> notificationService.notify(
                profile.getAccountId(), NotificationType.WALLET, title, content, NotificationRefType.WALLET_TOPUP, topupId.longValue()));
        log.info("Admin {} resolved mismatch top-up {}: {} ({})", adminAccountId, topup.getTopupCode(), request.getAction(), note);
    }

    /**
     * A transfer no order took (late, sent twice, wrong amount for an order, or naming nothing): the admin credits it to
     * a customer's wallet, records that the shop sent it back by bank (the bank reference, used once), or only records
     * a note. Settled once; who and when are kept, and the customer is told when the wallet is credited.
     */
    public void resolveTransfer(Integer adminAccountId, Integer eventId, ResolveTransferRequest request) {
        PaymentWebhookEvent event = eventRepository.findForUpdate(eventId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy giao dịch #" + eventId));
        if (!event.needsResolution()) {
            throw new ConflictException("Giao dịch này đã khớp lệnh, không cần xử lý");
        }
        if (event.getResolution() != null) {
            throw new ConflictException("Giao dịch đã được xử lý: " + WalletLabels.transferResolution(event.getResolution()));
        }
        String note = request.getNote().trim();
        String action = request.getAction();
        if (PaymentWebhookEvent.RESOLVED_WALLET.equals(action)) {
            String code = request.getCustomerCode() == null ? "" : request.getCustomerCode().trim();
            if (code.isEmpty()) {
                throw new BadRequestException("Nhập mã khách hàng nhận tiền vào ví");
            }
            CustomerProfile customer = customerProfileRepository.findByCustomerCode(code)
                    .filter(profile -> profile.getDeletedAt() == null)
                    .orElseThrow(() -> new BadRequestException("Không tìm thấy khách hàng " + code));
            if (customer.getAccountId() == null) {
                throw new BadRequestException("Khách " + code + " mua tại quầy, không có ví. Hãy chuyển trả qua ngân hàng.");
            }
            walletService.credit(customer.getCustomerId(), new WalletService.Entry(WalletTransactionType.ADMIN_ADJUST,
                    event.getAmount(), null, "Nhận chuyển khoản " + event.getProviderTransactionId() + ": " + note, adminAccountId));
            event.setResolvedCustomerId(customer.getCustomerId());
            notificationService.notify(customer.getAccountId(), NotificationType.WALLET,
                    "Đã cộng " + MoneyFormat.vnd(event.getAmount()) + " vào Ví LoveTee",
                    "Shop đã kiểm tra khoản chuyển khoản " + MoneyFormat.vnd(event.getAmount()) + " của bạn và cộng vào ví. " + note,
                    null, null);
        } else if (PaymentWebhookEvent.RESOLVED_BANK.equals(action)) {
            String reference = request.getReference() == null ? "" : request.getReference().trim();
            if (reference.isEmpty()) {
                throw new BadRequestException("Nhập mã giao dịch ngân hàng của lần chuyển trả");
            }
            if (eventRepository.existsByResolutionReference(reference)) {
                throw new ConflictException("Mã giao dịch " + reference + " đã dùng cho một lần chuyển trả khác");
            }
            event.setResolutionReference(reference);
        }
        event.setResolution(action);
        event.setResolutionNote(note);
        event.setResolvedByAccountId(adminAccountId);
        event.setResolvedAt(LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS));
        eventRepository.saveAndFlush(event);
        log.info("Admin {} settled transfer {} ({}): {} ({})", adminAccountId, event.getProviderTransactionId(),
                event.getAmount(), action, note);
    }
}
