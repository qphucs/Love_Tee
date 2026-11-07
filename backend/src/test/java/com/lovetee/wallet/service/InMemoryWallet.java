package com.lovetee.wallet.service;

import com.lovetee.wallet.entity.WalletTransaction;
import com.lovetee.wallet.repository.WalletBalanceRepository;
import com.lovetee.wallet.repository.WalletTransactionRepository;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.locks.ReentrantLock;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * A real WalletService over in-memory balances and ledger. lockBalance takes a per-customer lock that is held until
 * the surrounding inTransaction(...) ends, like the UPDLOCK on customer_profiles is held until the commit.
 */
public class InMemoryWallet {

    public static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");
    public static final LocalDateTime NOW = LocalDateTime.of(2026, 10, 21, 10, 0);

    public final Map<Long, BigDecimal> balances = new ConcurrentHashMap<>();
    public final List<WalletTransaction> ledger = Collections.synchronizedList(new ArrayList<>());
    public final WalletService service;
    public final Clock clock;

    private final Map<Long, ReentrantLock> locks = new ConcurrentHashMap<>();
    private final AtomicInteger ids = new AtomicInteger();

    public InMemoryWallet() {
        this(fixedClock());
    }

    public static Clock fixedClock() {
        return Clock.fixed(NOW.atZone(VN).toInstant(), VN);
    }

    public InMemoryWallet(Clock clock) {
        this.clock = clock;
        WalletBalanceRepository balanceRepository = mock(WalletBalanceRepository.class);
        when(balanceRepository.lockBalance(anyLong())).thenAnswer(call -> {
            Long customerId = call.getArgument(0);
            locks.computeIfAbsent(customerId, id -> new ReentrantLock()).lock();
            return Optional.ofNullable(balances.get(customerId));
        });
        when(balanceRepository.balance(anyLong())).thenAnswer(call -> Optional.ofNullable(balances.get((Long) call.getArgument(0))));
        when(balanceRepository.setBalance(anyLong(), any())).thenAnswer(call -> {
            balances.put(call.getArgument(0), call.getArgument(1));
            return 1;
        });
        WalletTransactionRepository transactionRepository = mock(WalletTransactionRepository.class);
        when(transactionRepository.save(any(WalletTransaction.class))).thenAnswer(call -> {
            WalletTransaction row = call.getArgument(0);
            row.setWalletTransactionId(ids.incrementAndGet());
            ledger.add(row);
            return row;
        });
        service = new WalletService(balanceRepository, transactionRepository, clock);
    }

    public InMemoryWallet open(Long customerId, long balance) {
        balances.put(customerId, BigDecimal.valueOf(balance));
        if (balance != 0) {
            // the opening balance has its ledger line, so the invariant holds from the start
            ledger.add(WalletTransaction.builder().customerId(customerId).type("admin_adjust")
                    .amount(BigDecimal.valueOf(balance)).balanceAfter(BigDecimal.valueOf(balance)).build());
        }
        return this;
    }

    public BigDecimal balance(Long customerId) {
        return balances.get(customerId);
    }

    /** Runs a call as one transaction: the wallet row locks taken inside are released at the end, even on error. */
    public void inTransaction(Runnable call) {
        try {
            call.run();
        } finally {
            for (ReentrantLock lock : locks.values()) {
                while (lock.isHeldByCurrentThread()) {
                    lock.unlock();
                }
            }
        }
    }

    /** database/checks/wallet_invariant.sql: balance = SUM(ledger) and the last balance_after = balance. */
    public List<String> invariantViolations() {
        List<String> problems = new ArrayList<>();
        balances.forEach((customerId, balance) -> {
            List<WalletTransaction> rows;
            synchronized (ledger) {
                rows = ledger.stream().filter(row -> customerId.equals(row.getCustomerId())).toList();
            }
            BigDecimal sum = rows.stream().map(WalletTransaction::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
            if (sum.compareTo(balance) != 0) {
                problems.add("customer " + customerId + ": balance " + balance + " <> ledger " + sum);
            }
            if (!rows.isEmpty() && rows.get(rows.size() - 1).getBalanceAfter().compareTo(balance) != 0) {
                problems.add("customer " + customerId + ": last balance_after <> balance");
            }
            if (balance.signum() < 0) {
                problems.add("customer " + customerId + ": negative balance " + balance);
            }
        });
        return problems;
    }

    public long count(String type) {
        synchronized (ledger) {
            return ledger.stream().filter(row -> type.equals(row.getType())).count();
        }
    }
}
