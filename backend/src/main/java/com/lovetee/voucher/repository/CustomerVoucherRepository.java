package com.lovetee.voucher.repository;

import com.lovetee.voucher.entity.CustomerVoucher;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface CustomerVoucherRepository extends JpaRepository<CustomerVoucher, Integer> {

    /** Records of one voucher owned by the customer or shared with the customer's couple (any status). */
    @Query("""
            SELECT cv FROM CustomerVoucher cv
            WHERE cv.voucher.voucherId = :voucherId
              AND (cv.customerId = :customerId OR (:coupleId IS NOT NULL AND cv.coupleId = :coupleId))
            """)
    List<CustomerVoucher> findOwnedOfVoucher(@Param("customerId") Integer customerId,
                                             @Param("coupleId") Integer coupleId,
                                             @Param("voucherId") Integer voucherId);

    /** Vouchers of the customer and of the customer's couple, voucher loaded (cancelled ones excluded). */
    @Query("""
            SELECT cv FROM CustomerVoucher cv JOIN FETCH cv.voucher
            WHERE cv.status <> 'cancelled'
              AND (cv.customerId = :customerId OR (:coupleId IS NOT NULL AND cv.coupleId = :coupleId))
            """)
    List<CustomerVoucher> findMine(@Param("customerId") Integer customerId, @Param("coupleId") Integer coupleId);

    /** Voucher ids of public codes the customer has already used (one use per customer). */
    @Query("""
            SELECT DISTINCT cv.voucher.voucherId FROM CustomerVoucher cv
            WHERE cv.customerId = :customerId AND cv.status = 'used'
            """)
    List<Integer> findUsedVoucherIds(@Param("customerId") Integer customerId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT cv FROM CustomerVoucher cv WHERE cv.customerVoucherId = :id")
    Optional<CustomerVoucher> findForUpdate(@Param("id") Integer id);

    @Query("SELECT cv FROM CustomerVoucher cv JOIN FETCH cv.voucher WHERE cv.coupleId = :coupleId ORDER BY cv.assignedAt DESC")
    List<CustomerVoucher> findByCoupleIdWithVoucher(@Param("coupleId") Integer coupleId);

    boolean existsByVoucherVoucherId(Integer voucherId);

    /** Daily job: available vouchers past their expiry date. */
    @Modifying
    @Query("""
            UPDATE CustomerVoucher cv SET cv.status = 'expired'
            WHERE cv.status = 'available' AND cv.expiresAt IS NOT NULL AND cv.expiresAt < :now
            """)
    int expireOverdue(@Param("now") LocalDateTime now);

    /** Milestone vouchers still available that expire in the given window (reminders). */
    @Query("""
            SELECT cv FROM CustomerVoucher cv JOIN FETCH cv.voucher
            WHERE cv.status = 'available' AND cv.milestoneId IS NOT NULL
              AND cv.expiresAt > :from AND cv.expiresAt <= :until
            """)
    List<CustomerVoucher> findMilestoneVouchersExpiringBetween(@Param("from") LocalDateTime from,
                                                               @Param("until") LocalDateTime until);

    /** A couple broke up: its unused vouchers can no longer be used. */
    @Modifying
    @Query("UPDATE CustomerVoucher cv SET cv.status = 'cancelled' WHERE cv.coupleId = :coupleId AND cv.status = 'available'")
    int cancelAvailableOfCouple(@Param("coupleId") Integer coupleId);

    /**
     * [voucherId, all records, issued, still usable] per voucher. Issued excludes the records created when a public code was used
     * (assigned and used at the same moment).
     */
    @Query("""
            SELECT cv.voucher.voucherId, COUNT(cv),
                   SUM(CASE WHEN cv.milestoneId IS NOT NULL OR cv.usedAt IS NULL OR cv.assignedAt <> cv.usedAt
                            THEN 1 ELSE 0 END),
                   SUM(CASE WHEN cv.status = 'available' AND (cv.expiresAt IS NULL OR cv.expiresAt > :now)
                            THEN 1 ELSE 0 END)
            FROM CustomerVoucher cv
            WHERE cv.voucher.voucherId IN :voucherIds
            GROUP BY cv.voucher.voucherId
            """)
    List<Object[]> countByVoucher(@Param("voucherIds") Collection<Integer> voucherIds, @Param("now") LocalDateTime now);
}
