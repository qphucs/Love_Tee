package com.lovetee.wallet.demo;

import com.lovetee.account.Account;
import com.lovetee.account.AccountRepository;
import com.lovetee.security.Roles;
import com.lovetee.cart.dto.AddToCartRequest;
import com.lovetee.cart.service.CartService;
import com.lovetee.checkout.dto.CreateInvoiceRequest;
import com.lovetee.checkout.service.InvoiceService;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.shop.StoreSettingsRequest;
import com.lovetee.shop.StoreSettingsService;
import com.lovetee.shop.StoreSettingsView;
import com.lovetee.wallet.bank.HolderNames;
import com.lovetee.wallet.dto.WalletDtos.*;
import com.lovetee.wallet.repository.WalletTransactionRepository;
import com.lovetee.wallet.service.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

/**
 * Demo data of Ví LoveTee, made ONLY through the real services (orders, webhook of the demo provider, withdrawals,
 * bank accounts, adjustments), so the ledger and the invariants hold exactly as in real use.
 * Off by default; never in prod. Run once with: --app.demo.wallet-seed=true (dev profile, demo provider).
 * A demo customer that already has a wallet line is skipped, so running it again changes nothing.
 * Demo customers: love.minh / lan / khoa / tuan / vy @lovetee.demo (password 123456, from data.sql).
 */
@Slf4j
@Component
@Profile("!prod")
@ConditionalOnProperty(name = "app.demo.wallet-seed", havingValue = "true")
@Order(50)
@RequiredArgsConstructor
public class WalletDemoSeeder implements ApplicationRunner {

    private static final String PASSWORD = "123456";

    private final CustomerProfileRepository customerProfileRepository;
    private final AccountRepository accountRepository;
    private final WalletTransactionRepository transactionRepository;
    private final StoreSettingsService storeSettingsService;
    private final TopupService topupService;
    private final DemoTopupSimulator simulator;
    private final BankAccountService bankAccountService;
    private final WithdrawalService withdrawalService;
    private final WalletAdminService adminService;
    private final CartService cartService;
    private final InvoiceService invoiceService;
    private final NamedParameterJdbcTemplate jdbc;

    @Override
    public void run(ApplicationArguments args) {
        ensureReceivingAccount();
        Integer admin = accountRepository.findByRoleInAndStatus(List.of(Roles.ADMIN), "active").stream()
                .map(Account::getAccountId).findFirst().orElse(null);
        seed("CUSLOVE01", customer -> {
            BankAccountView bank = verifiedBank(customer, "VCB", "0071000123456", admin);
            paidTopup(customer, 500_000);
            WithdrawalView done = withdraw(customer, bank, 100_000);
            withdrawalService.approve(admin, done.withdrawalId());
            withdrawalService.complete(admin, done.withdrawalId(), "FT-DEMO-0001");
            withdraw(customer, bank, 150_000); // stays pending for the admin
        });
        seed("CUSLOVE02", customer -> {
            BankAccountView bank = verifiedBank(customer, "MB", "0966100002", admin);
            paidTopup(customer, 300_000);
            TopupView wrong = topupService.create(customer.getCustomerId(), BigDecimal.valueOf(200_000));
            simulator.simulatePaid(customer.getCustomerId(), wrong.topupId(), BigDecimal.valueOf(150_000)); // mismatch
            WithdrawalView rejected = withdraw(customer, bank, 50_000);
            withdrawalService.reject(admin, rejected.withdrawalId(), "Tên chủ tài khoản không khớp (dữ liệu demo)");
        });
        seed("CUSLOVE03", customer -> {
            bankAccountService.add(customer.getAccountId(), customer.getCustomerId(), bankRequest(customer, "TCB", "19036610003"));
            topupService.create(customer.getCustomerId(), BigDecimal.valueOf(100_000)); // waits for the transfer
        });
        seed("CUSLOVE04", customer -> {
            BankAccountView bank = verifiedBank(customer, "ACB", "9661000044", admin);
            paidTopup(customer, 1_000_000);
            AdjustRequest gift = new AdjustRequest();
            gift.setAmount(BigDecimal.valueOf(50_000));
            gift.setReason("Quà tri ân khách hàng thân thiết (dữ liệu demo)");
            adminService.adjust(admin, customer.getCustomerId(), gift);
            WithdrawalView cancelled = withdraw(customer, bank, 60_000);
            withdrawalService.cancel(customer.getAccountId(), customer.getCustomerId(), cancelled.withdrawalId());
            orderPaidPartlyByWallet(customer, BigDecimal.valueOf(100_000));
        });
        seed("CUSLOVE05", customer -> paidTopup(customer, 200_000));
    }

    private interface Scenario {
        void play(CustomerProfile customer);
    }

    /** Plays one customer's story unless that wallet already has a line; a failure is logged, the others go on. */
    private void seed(String customerCode, Scenario scenario) {
        Optional<CustomerProfile> found = jdbc.queryForList("SELECT customer_id FROM customer_profiles WHERE customer_code = :code",
                        new MapSqlParameterSource("code", customerCode), Long.class).stream().findFirst()
                .flatMap(customerProfileRepository::findById)
                .filter(profile -> profile.getAccountId() != null);
        if (found.isEmpty()) {
            log.warn("Wallet demo: customer {} not found, skipped", customerCode);
            return;
        }
        CustomerProfile customer = found.get();
        if (!transactionRepository.search(customer.getCustomerId(), null, null, null, PageRequest.of(0, 1)).isEmpty()) {
            log.info("Wallet demo: {} already has wallet history, skipped", customerCode);
            return;
        }
        try {
            scenario.play(customer);
            log.info("Wallet demo: {} seeded", customerCode);
        } catch (RuntimeException e) {
            log.warn("Wallet demo: {} stopped: {}", customerCode, e.getMessage());
        }
    }

    /** Top-ups need the shop's receiving account: a demo one is set only when none exists. */
    private void ensureReceivingAccount() {
        if (storeSettingsService.receivingAccount().isPresent()) {
            return;
        }
        StoreSettingsView current = storeSettingsService.settings();
        StoreSettingsRequest request = new StoreSettingsRequest();
        request.setStoreName(current.storeName());
        request.setPhone(current.phone());
        request.setEmail(current.email());
        request.setAddress(current.address());
        request.setReceiptFooter(current.receiptFooter());
        request.setBankCode("VCB");
        request.setBankAccountNumber("1029384756");
        request.setBankAccountHolder("LOVETEE DEMO");
        storeSettingsService.update(request, null);
        log.info("Wallet demo: receiving account VCB 1029384756 set (demo)");
    }

    private void paidTopup(CustomerProfile customer, long amount) {
        TopupView topup = topupService.create(customer.getCustomerId(), BigDecimal.valueOf(amount));
        simulator.simulatePaid(customer.getCustomerId(), topup.topupId(), null);
    }

    private BankAccountRequest bankRequest(CustomerProfile customer, String bankCode, String number) {
        BankAccountRequest request = new BankAccountRequest();
        request.setBankCode(bankCode);
        request.setAccountNumber(number);
        request.setAccountHolder(HolderNames.normalize(customer.getFullName()));
        request.setCurrentPassword(PASSWORD);
        return request;
    }

    private BankAccountView verifiedBank(CustomerProfile customer, String bankCode, String number, Integer admin) {
        BankAccountView bank = bankAccountService.add(customer.getAccountId(), customer.getCustomerId(), bankRequest(customer, bankCode, number));
        bankAccountService.decideByAdmin(customer.getCustomerId(), bank.bankAccountId(), "verified");
        return bank;
    }

    private WithdrawalView withdraw(CustomerProfile customer, BankAccountView bank, long amount) {
        WithdrawalRequest request = new WithdrawalRequest();
        request.setAmount(BigDecimal.valueOf(amount));
        request.setBankAccountId(bank.bankAccountId());
        request.setCurrentPassword(PASSWORD);
        return withdrawalService.create(customer.getAccountId(), customer.getCustomerId(), request);
    }

    /** One online order (first shirt in stock) paid partly from the wallet, the rest cash on delivery. */
    private void orderPaidPartlyByWallet(CustomerProfile customer, BigDecimal walletAmount) {
        Long variantId = jdbc.queryForList("""
                SELECT TOP 1 v.variant_id FROM product_variants v
                JOIN products p ON p.product_id = v.product_id
                JOIN inventories i ON i.variant_id = v.variant_id
                WHERE v.is_active = 1 AND p.is_active = 1 AND i.stock_quantity > 5
                ORDER BY v.variant_id
                """, new MapSqlParameterSource(), Long.class).stream().findFirst().orElse(null);
        if (variantId == null) {
            log.warn("Wallet demo: no shirt in stock, order skipped");
            return;
        }
        cartService.addItem(customer.getCustomerId(), AddToCartRequest.builder().variantId(variantId).quantity(1).build());
        invoiceService.createInvoice(customer.getCustomerId(), CreateInvoiceRequest.builder()
                .recipientName(customer.getFullName())
                .receiverPhone(customer.getPhone() != null ? customer.getPhone() : "0966100004")
                .receiverFullAddress("12 Nguyễn Huệ, Phường Sài Gòn, Thành phố Hồ Chí Minh (dữ liệu demo)")
                .paymentMethod("cod")
                .walletAmount(walletAmount)
                .build());
    }
}
