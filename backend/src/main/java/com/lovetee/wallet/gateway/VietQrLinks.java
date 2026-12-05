package com.lovetee.wallet.gateway;

import com.lovetee.shop.StoreBankAccount;
import com.lovetee.wallet.bank.BankCatalog;
import org.springframework.web.util.UriComponentsBuilder;

import java.math.BigDecimal;

/**
 * Transfer QR image of the VietQR (NAPAS 247) standard, drawn by the public VietQR "quick link" service: any banking
 * app scans it and fills in bank, account, amount and transfer text. Null when the bank has no BIN in the list.
 */
public final class VietQrLinks {

    private static final String BASE = "https://img.vietqr.io/image/";

    private VietQrLinks() {
    }

    public static String imageUrl(BankCatalog catalog, StoreBankAccount account, BigDecimal amount, String content) {
        return catalog.find(account.bankCode())
                .map(bank -> UriComponentsBuilder.fromHttpUrl(BASE + bank.bin() + "-" + account.accountNumber() + "-compact2.png")
                        .queryParam("amount", amount.toBigInteger())
                        .queryParam("addInfo", content)
                        .queryParam("accountName", account.accountHolder())
                        .encode()
                        .toUriString())
                .orElse(null);
    }

    private static final String SEPAY_BASE = "https://qr.sepay.vn/img";

    /**
     * Same VietQR, drawn by SePay's QR service (docs.sepay.vn/tao-qr-code-vietqr-dong.html): bank = BIN of the bank list,
     * des = transfer text (the order / top-up code SePay's webhook reports back). Null when the bank has no BIN.
     */
    public static String sepayImageUrl(BankCatalog catalog, StoreBankAccount account, BigDecimal amount, String content) {
        return catalog.find(account.bankCode())
                .map(bank -> UriComponentsBuilder.fromHttpUrl(SEPAY_BASE)
                        .queryParam("acc", account.accountNumber())
                        .queryParam("bank", bank.bin())
                        .queryParam("amount", amount.toBigInteger())
                        .queryParam("des", content)
                        .queryParam("template", "compact")
                        .encode()
                        .toUriString())
                .orElse(null);
    }
}
