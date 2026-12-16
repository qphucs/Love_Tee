package com.lovetee.wallet.service;

import com.lovetee.checkout.repository.InvoiceRefundRepository;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.wallet.repository.PaymentWebhookEventRepository;
import com.lovetee.wallet.repository.WalletWithdrawalRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * A bank reference of money the shop sent out proves one transfer: it is used once across refunds of invoices, wallet
 * withdrawals and stray transfers sent back.
 */
@Component
@RequiredArgsConstructor
public class BankReferenceGuard {

    private final InvoiceRefundRepository refunds;
    private final WalletWithdrawalRepository withdrawals;
    private final PaymentWebhookEventRepository events;

    /** 409 when the reference was already given for money sent out; a blank one is ignored. */
    public void requireUnused(String reference) {
        if (reference == null || reference.isBlank()) {
            return;
        }
        String code = reference.trim();
        if (refunds.existsByTransferReference(code) || withdrawals.existsByTransferReference(code)
                || events.existsByResolutionReference(code)) {
            throw new ConflictException("Mã giao dịch " + code + " đã dùng cho một lần chuyển tiền khác");
        }
    }
}
