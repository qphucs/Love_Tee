package com.lovetee.wallet.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.wallet.entity.WalletTransaction;
import com.lovetee.wallet.entity.WalletTransactionType;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** The single place where balances change: ledger line for every change, never negative, safe under concurrency. */
class WalletServiceTest {

    private final InMemoryWallet wallet = new InMemoryWallet().open(1L, 100_000);

    private static WalletService.Entry entry(WalletTransactionType type, long amount) {
        return new WalletService.Entry(type, BigDecimal.valueOf(amount), 7, "test", null);
    }

    @Test
    void creditAndDebitWriteSignedLedgerLinesWithTheBalanceAfter() {
        WalletTransaction in = wallet.service.credit(1L, entry(WalletTransactionType.TOPUP, 50_000));
        WalletTransaction out = wallet.service.debit(1L, entry(WalletTransactionType.PAYMENT_OUT, 120_000));

        assertThat(in.getAmount()).isEqualByComparingTo("50000");
        assertThat(in.getBalanceAfter()).isEqualByComparingTo("150000");
        assertThat(in.getReferenceType()).isEqualTo("topup");
        assertThat(out.getAmount()).isEqualByComparingTo("-120000");
        assertThat(out.getBalanceAfter()).isEqualByComparingTo("30000");
        assertThat(out.getReferenceType()).isEqualTo("invoice");
        assertThat(wallet.balance(1L)).isEqualByComparingTo("30000");
        assertThat(wallet.invariantViolations()).isEmpty();
    }

    @Test
    void aDebitLargerThanTheBalanceIsRefusedAndWritesNothing() {
        int lines = wallet.ledger.size();
        assertThatThrownBy(() -> wallet.service.debit(1L, entry(WalletTransactionType.WITHDRAW, 100_001)))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("Số dư ví không đủ");
        assertThat(wallet.balance(1L)).isEqualByComparingTo("100000");
        assertThat(wallet.ledger).hasSize(lines);
    }

    @Test
    void amountsAreWholePositiveDong() {
        assertThatThrownBy(() -> wallet.service.credit(1L, entry(WalletTransactionType.TOPUP, 0)))
                .isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> wallet.service.credit(1L, new WalletService.Entry(WalletTransactionType.TOPUP,
                new BigDecimal("10.50"), 1, null, null))).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> wallet.service.credit(9L, entry(WalletTransactionType.TOPUP, 1_000)))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    /** 20 parallel debits of 30.000 on 100.000: exactly 3 pass, the balance never goes below 0, the ledger matches. */
    @Test
    void concurrentDebitsNeverGoNegative() throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(8);
        CountDownLatch start = new CountDownLatch(1);
        AtomicInteger refused = new AtomicInteger();
        List<Future<?>> calls = new ArrayList<>();
        for (int i = 0; i < 20; i++) {
            calls.add(pool.submit(() -> {
                start.await();
                wallet.inTransaction(() -> {
                    try {
                        wallet.service.debit(1L, entry(WalletTransactionType.PAYMENT_OUT, 30_000));
                    } catch (BadRequestException e) {
                        refused.incrementAndGet();
                    }
                });
                return null;
            }));
        }
        start.countDown();
        for (Future<?> call : calls) {
            call.get(10, TimeUnit.SECONDS);
        }
        pool.shutdown();

        assertThat(wallet.count("payment_out")).isEqualTo(3);
        assertThat(refused.get()).isEqualTo(17);
        assertThat(wallet.balance(1L)).isEqualByComparingTo("10000");
        assertThat(wallet.invariantViolations()).isEmpty();
    }
}
