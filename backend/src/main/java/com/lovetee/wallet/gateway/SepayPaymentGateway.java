package com.lovetee.wallet.gateway;

import com.lovetee.common.exception.NotImplementedException;
import com.lovetee.shop.StoreBankAccount;
import com.lovetee.wallet.bank.BankCatalog;
import com.lovetee.wallet.config.PaymentProperties;
import com.lovetee.wallet.entity.WalletTopup;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Component;

/**
 * SePay (app.payment.provider=sepay): SKELETON ONLY. Keys come from the environment (SEPAY_API_KEY,
 * SEPAY_ACCOUNT_NUMBER), never from the repository. Until the integration is written, its webhook answers 501 and
 * nothing is credited.
 *
 * TODO đối chiếu tài liệu SePay khi tích hợp: cách xác thực webhook (header / khoá), cấu trúc JSON (mã giao dịch,
 * số tiền, nội dung chuyển khoản, số tài khoản nhận, thời gian), mã phản hồi SePay chờ đợi, và ảnh QR của SePay.
 */
@Component
@RequiredArgsConstructor
public class SepayPaymentGateway implements PaymentGateway {

    private static final String NOT_READY = "Cổng SePay chưa được tích hợp trên máy chủ này";

    private final PaymentProperties properties;
    private final BankCatalog bankCatalog;

    @Override
    public String provider() {
        return PaymentProperties.SEPAY;
    }

    /** False until verifyWebhook / parseWebhook are written against the SePay documentation. */
    @Override
    public boolean isConfigured() {
        // TODO đối chiếu tài liệu SePay khi tích hợp: trả về true khi đã có apiKey và đã viết xác thực + đọc webhook
        return false;
    }

    /** Same bank transfer as the demo (the account linked with SePay); the QR is the standard VietQR image. */
    @Override
    public TopupInstruction createTopupInstruction(WalletTopup topup, StoreBankAccount account) {
        return new TopupInstruction(account.bankCode(), account.bankName(), account.accountNumber(), account.accountHolder(),
                topup.getAmount(), topup.getTopupCode(),
                VietQrLinks.imageUrl(bankCatalog, account, topup.getAmount(), topup.getTopupCode()), topup.getExpiresAt());
    }

    @Override
    public boolean verifyWebhook(HttpHeaders headers, String rawBody) {
        // TODO đối chiếu tài liệu SePay khi tích hợp (properties.sepay().apiKey())
        throw new NotImplementedException(NOT_READY);
    }

    @Override
    public IncomingTransfer parseWebhook(String rawBody) {
        // TODO đối chiếu tài liệu SePay khi tích hợp
        throw new NotImplementedException(NOT_READY);
    }

    String apiKey() {
        return properties.sepay().apiKey();
    }
}
