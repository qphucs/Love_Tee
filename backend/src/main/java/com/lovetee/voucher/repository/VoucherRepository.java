package com.lovetee.voucher.repository;

import com.lovetee.voucher.entity.Voucher;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface VoucherRepository extends JpaRepository<Voucher, Integer>, JpaSpecificationExecutor<Voucher> {

    /** Codes are stored upper case; the column collation is case-insensitive as well. */
    Optional<Voucher> findByCode(String code);

    boolean existsByCode(String code);

    /**
     * SQL Server application lock held until the transaction ends: creating a mini game prize voucher (GAPGAU-...)
     * happens one transaction at a time, so a code is never inserted twice. Returns sp_getapplock's result (>= 0: held).
     */
    @Query(value = """
            DECLARE @result INT;
            EXEC @result = sp_getapplock @Resource = 'lovetee_prize_vouchers', @LockMode = 'Exclusive',
                 @LockOwner = 'Transaction', @LockTimeout = 10000;
            SELECT @result;
            """, nativeQuery = true)
    Integer lockPrizeTemplates();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT v FROM Voucher v WHERE v.voucherId = :voucherId")
    Optional<Voucher> findForUpdate(@Param("voucherId") Integer voucherId);

    /** Public codes running now. */
    @Query("""
            SELECT v FROM Voucher v
            WHERE v.isPublic = true AND v.isActive = true AND v.startDate <= :now AND v.endDate >= :now
            """)
    List<Voucher> findRunningPublic(@Param("now") LocalDateTime now);

    /** Every voucher running now, public and private (the "Đang chạy" of Quản lý voucher), by code. */
    @Query("""
            SELECT v FROM Voucher v
            WHERE v.isActive = true AND v.startDate <= :now AND v.endDate >= :now
            ORDER BY v.code
            """)
    List<Voucher> findRunning(@Param("now") LocalDateTime now);

    long countByIsActiveTrueAndStartDateLessThanEqualAndEndDateGreaterThanEqual(LocalDateTime start, LocalDateTime end);

    long countByIsActiveTrueAndEndDateBetween(LocalDateTime from, LocalDateTime until);

    @Query("SELECT COALESCE(SUM(v.usedCount), 0) FROM Voucher v")
    long sumUsedCount();

    long countByDiscountTypeIn(java.util.Collection<String> discountTypes);

    /** Gift vouchers on now or later that hand over this gift variant (a gift item in use cannot be switched off). */
    @Query("select v from Voucher v where v.giftVariantId in :variantIds and v.isActive = true and v.endDate > :now")
    List<Voucher> findActiveWithGift(@Param("variantIds") java.util.Collection<Integer> variantIds,
                                     @Param("now") LocalDateTime now);
}
