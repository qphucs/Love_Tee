package com.lovetee.pos.repository;

import com.lovetee.pos.entity.PosShift;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

@Repository
public interface PosShiftRepository extends JpaRepository<PosShift, Integer> {

    /** The open shift of a staff member (UX_pos_shifts_staff_open: at most one). */
    @Query("SELECT s FROM PosShift s WHERE s.staffId = :staffId AND s.closedAt IS NULL")
    Optional<PosShift> findOpenByStaffId(@Param("staffId") Integer staffId);

    /** The shift row locked until the transaction ends: a sale and the closing of the shift never overlap. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM PosShift s WHERE s.shiftId = :shiftId")
    Optional<PosShift> findForUpdate(@Param("shiftId") Integer shiftId);

    /** [payment method, amount] of the successful payments of the shift's invoices (refunded ones excluded). */
    @Query(value = """
            SELECT t.payment_method, COALESCE(SUM(t.amount), 0)
            FROM payment_transactions t
            JOIN invoices i ON i.invoice_id = t.invoice_id
            WHERE i.shift_id = :shiftId AND t.status = 'success'
            GROUP BY t.payment_method
            """, nativeQuery = true)
    List<Object[]> paymentsByMethod(@Param("shiftId") Integer shiftId);

    /** [number of invoices, total] of the shift, invoices still in effect only. */
    @Query(value = """
            SELECT COUNT(*), COALESCE(SUM(grand_total), 0)
            FROM invoices
            WHERE shift_id = :shiftId AND invoice_status NOT IN ('cancelled', 'refunded')
            """, nativeQuery = true)
    List<Object[]> salesOf(@Param("shiftId") Integer shiftId);

    default BigDecimal cashOf(Integer shiftId) {
        return paymentsByMethod(shiftId).stream()
                .filter(row -> "cash".equals(row[0]))
                .map(row -> (BigDecimal) row[1])
                .findFirst().orElse(BigDecimal.ZERO);
    }
}
