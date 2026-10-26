package com.lovetee.wallet.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.util.MoneyFormat;
import com.lovetee.wallet.entity.WalletTransaction;
import com.lovetee.wallet.entity.WalletTransactionType;
import com.lovetee.wallet.repository.WalletBalanceRepository;
import com.lovetee.wallet.repository.WalletTransactionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;

/**
 * The ONLY place where a Ví LoveTee balance changes. Every change locks the customer's profile row, never lets the
 * balance go below 0 and writes one wallet_transactions row with the signed amount and the balance after it, in the
 * caller's transaction: balance = SUM(amount) of the ledger (database/checks/wallet_invariant.sql).
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class WalletService {

    private final WalletBalanceRepository balanceRepository;
    private final WalletTransactionRepository transactionRepository;
    private final Clock clock;

    /** Who and why behind a wallet change; referenceId points to the invoice / top-up / withdrawal. */
    public record Entry(WalletTransactionType type, BigDecimal amount, Integer referenceId, String note,
                        Integer actorAccountId) {
    }

    /** Current balance, with the row locked until the transaction ends (limits checked under it stay true). */
    public BigDecimal lock(Long customerId) {
        return balanceRepository.lockBalance(customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy ví của khách hàng"));
    }

    @Transactional(readOnly = true)
    public BigDecimal balance(Long customerId) {
        return balanceRepository.balance(customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy ví của khách hàng"));
    }

    /** Money into the wallet (amount > 0). */
    public WalletTransaction credit(Long customerId, Entry entry) {
        return apply(customerId, entry, positive(entry.amount()));
    }

    /** Money out of the wallet (amount > 0); 400 "Số dư ví không đủ" when the balance is smaller. */
    public WalletTransaction debit(Long customerId, Entry entry) {
        return apply(customerId, entry, positive(entry.amount()).negate());
    }

    private WalletTransaction apply(Long customerId, Entry entry, BigDecimal signedAmount) {
        BigDecimal balance = lock(customerId);
        BigDecimal after = balance.add(signedAmount);
        if (after.signum() < 0) {
            throw new BadRequestException("Số dư ví không đủ: hiện có " + MoneyFormat.vnd(balance) + ", cần "
                    + MoneyFormat.vnd(signedAmount.negate()));
        }
        balanceRepository.setBalance(customerId, after);
        WalletTransaction saved = transactionRepository.save(WalletTransaction.builder()
                .customerId(customerId)
                .type(entry.type().getCode())
                .amount(signedAmount)
                .balanceAfter(after)
                .referenceType(entry.type().getReferenceType())
                .referenceId(entry.referenceId())
                .note(truncate(entry.note()))
                .createdByAccountId(entry.actorAccountId())
                .createdAt(LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS))
                .build());
        log.info("Wallet of customer {}: {} {} -> {} ({} #{})", customerId, entry.type().getCode(), signedAmount, after,
                entry.type().getReferenceType(), entry.referenceId());
        return saved;
    }

    /** Whole VND above 0 (money has no decimals). */
    static BigDecimal positive(BigDecimal amount) {
        if (amount == null || amount.signum() <= 0) {
            throw new BadRequestException("Số tiền phải lớn hơn 0");
        }
        if (amount.stripTrailingZeros().scale() > 0) {
            throw new BadRequestException("Số tiền phải là số nguyên đồng");
        }
        return amount;
    }

    private static String truncate(String note) {
        return note == null || note.length() <= 255 ? note : note.substring(0, 255);
    }
}
