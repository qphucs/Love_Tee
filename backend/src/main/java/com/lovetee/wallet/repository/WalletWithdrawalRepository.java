package com.lovetee.wallet.repository;

import com.lovetee.wallet.entity.WalletWithdrawal;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.Optional;

public interface WalletWithdrawalRepository extends JpaRepository<WalletWithdrawal, Integer> {

    boolean existsByTransferReference(String transferReference);


    Page<WalletWithdrawal> findByCustomerId(Long customerId, Pageable pageable);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT w FROM WalletWithdrawal w WHERE w.withdrawalId = :withdrawalId")
    Optional<WalletWithdrawal> findForUpdate(@Param("withdrawalId") Integer withdrawalId);

    /** Requests of one day that count against the daily limits (cancelled and rejected ones gave the money back). */
    @Query("""
            SELECT COUNT(w) FROM WalletWithdrawal w
            WHERE w.customerId = :customerId AND w.createdAt >= :from AND w.createdAt < :to
              AND w.status NOT IN ('cancelled', 'rejected')
            """)
    long countCounted(@Param("customerId") Long customerId, @Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    @Query("""
            SELECT COALESCE(SUM(w.amount), 0) FROM WalletWithdrawal w
            WHERE w.customerId = :customerId AND w.createdAt >= :from AND w.createdAt < :to
              AND w.status NOT IN ('cancelled', 'rejected')
            """)
    BigDecimal sumCounted(@Param("customerId") Long customerId, @Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    @Query("SELECT COALESCE(SUM(w.amount), 0) FROM WalletWithdrawal w WHERE w.customerId = :customerId AND w.status IN :statuses")
    BigDecimal sumByStatuses(@Param("customerId") Long customerId, @Param("statuses") Collection<String> statuses);

    long countByCustomerIdAndStatusIn(Long customerId, Collection<String> statuses);

    long countByStatusIn(Collection<String> statuses);

    /**
     * Admin list: every filter null = all; status "waiting" = still to handle (pending, or approved by the former
     * two-step flow); created in [fromTime, toTime) (open ends: DateRanges.OPEN_START / OPEN_END).
     */
    @Query("""
            SELECT w FROM WalletWithdrawal w
            WHERE (:status IS NULL OR w.status = :status
                   OR (:status = 'waiting' AND w.status IN ('pending', 'approved')))
              AND (:code IS NULL OR w.withdrawalCode LIKE :code)
              AND (:customerId IS NULL OR w.customerId = :customerId)
              AND w.createdAt >= :fromTime AND w.createdAt < :toTime
            """)
    Page<WalletWithdrawal> search(@Param("status") String status, @Param("code") String code,
                                  @Param("customerId") Long customerId, @Param("fromTime") LocalDateTime fromTime,
                                  @Param("toTime") LocalDateTime toTime, Pageable pageable);
}
