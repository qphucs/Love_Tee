package com.lovetee.pos.repository;

import com.lovetee.pos.entity.PosShift;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface PosShiftRepository extends JpaRepository<PosShift, Integer> {

    /** The open shift of a staff member (UX_pos_shifts_staff_open: at most one). */
    /** Sales shifts opened for these work schedules (timesheet). */
    List<PosShift> findByScheduleIdIn(java.util.Collection<Integer> scheduleIds);

    /** Open shifts tied to a schedule whose admins were not told yet that they run late. */
    @Query("SELECT s FROM PosShift s WHERE s.closedAt IS NULL AND s.scheduleId IS NOT NULL AND s.overdueNotifiedAt IS NULL")
    List<PosShift> findOpenScheduledNotNotified();

    @Query("SELECT s FROM PosShift s WHERE s.staffId = :staffId AND s.closedAt IS NULL")
    Optional<PosShift> findOpenByStaffId(@Param("staffId") Integer staffId);

    /** Shifts opened in [from, to) (null = no bound) of one staff member (null = all), newest first. */
    @Query("""
            SELECT s FROM PosShift s
            WHERE (:staffId IS NULL OR s.staffId = :staffId)
              AND (:from IS NULL OR s.openedAt >= :from)
              AND (:to IS NULL OR s.openedAt < :to)
            ORDER BY s.openedAt DESC, s.shiftId DESC
            """)
    Page<PosShift> findHistory(@Param("staffId") Integer staffId, @Param("from") LocalDateTime from,
                               @Param("to") LocalDateTime to, Pageable pageable);

    /** The shift row locked until the transaction ends: a sale or a return and the closing never overlap. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM PosShift s WHERE s.shiftId = :shiftId")
    Optional<PosShift> findForUpdate(@Param("shiftId") Integer shiftId);

    /**
     * [payment method, amount] of the successful payments of the shift's invoices. Payments of a refunded invoice
     * are 'refunded', so they are left out; the amount is the part of the invoice paid (the change is not counted).
     */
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
}
