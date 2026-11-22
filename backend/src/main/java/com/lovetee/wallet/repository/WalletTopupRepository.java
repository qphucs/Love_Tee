package com.lovetee.wallet.repository;

import com.lovetee.wallet.entity.WalletTopup;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Optional;

public interface WalletTopupRepository extends JpaRepository<WalletTopup, Integer> {

    Page<WalletTopup> findByCustomerId(Long customerId, Pageable pageable);

    Optional<WalletTopup> findByTopupIdAndCustomerId(Integer topupId, Long customerId);

    /** Pending top-ups still inside their 30 minutes (the limit of 3 open orders). */
    long countByCustomerIdAndStatusAndExpiresAtAfter(Long customerId, String status, LocalDateTime now);

    long countByCustomerIdAndStatus(Long customerId, String status);

    /** The top-up named in a transfer text, locked until the transaction ends (one webhook credits it at most once). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT t FROM WalletTopup t WHERE t.topupCode = :code")
    Optional<WalletTopup> findByCodeForUpdate(@Param("code") String code);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT t FROM WalletTopup t WHERE t.topupId = :topupId")
    Optional<WalletTopup> findForUpdate(@Param("topupId") Integer topupId);

    /** Pending top-ups whose 30 minutes are over become expired (a later payment is still credited, flagged late). */
    @Modifying
    @Query("UPDATE WalletTopup t SET t.status = 'expired' WHERE t.status = 'pending' AND t.expiresAt <= :now")
    int expirePending(@Param("now") LocalDateTime now);

    /** Admin list: every filter null = all; created in [fromTime, toTime) (open ends: DateRanges.OPEN_START / OPEN_END). */
    @Query("""
            SELECT t FROM WalletTopup t
            WHERE (:status IS NULL OR t.status = :status)
              AND (:late IS NULL OR t.latePayment = :late)
              AND (:code IS NULL OR t.topupCode LIKE :code)
              AND (:customerId IS NULL OR t.customerId = :customerId)
              AND t.createdAt >= :fromTime AND t.createdAt < :toTime
            """)
    Page<WalletTopup> search(@Param("status") String status, @Param("late") Boolean late, @Param("code") String code,
                             @Param("customerId") Long customerId, @Param("fromTime") LocalDateTime fromTime,
                             @Param("toTime") LocalDateTime toTime, Pageable pageable);
}
