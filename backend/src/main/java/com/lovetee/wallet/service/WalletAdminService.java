package com.lovetee.wallet.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.util.MoneyFormat;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.notification.entity.NotificationType;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.wallet.dto.WalletDtos.AdjustRequest;
import com.lovetee.wallet.dto.WalletDtos.CustomerWalletView;
import com.lovetee.wallet.entity.WalletTransactionType;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Admin-only corrections of a wallet ("Điều chỉnh"): a signed amount with a mandatory reason, written to the ledger. */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class WalletAdminService {

    private final WalletService walletService;
    private final WalletQueryService queryService;
    private final CustomerProfileRepository customerProfileRepository;
    private final NotificationService notificationService;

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
}
