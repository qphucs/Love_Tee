package com.lovetee.pos.repository;

import com.lovetee.pos.entity.PosReturn;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.List;

public interface PosReturnRepository extends JpaRepository<PosReturn, Integer> {

    List<PosReturn> findByInvoiceIdOrderByReturnIdAsc(Integer invoiceId);

    boolean existsByInvoiceId(Integer invoiceId);

    /** [invoice_detail_id, quantity already returned] of an invoice. */
    @Query("""
            SELECT l.invoiceDetailId, SUM(l.quantity) FROM PosReturnLine l
            WHERE l.posReturn.invoiceId = :invoiceId GROUP BY l.invoiceDetailId
            """)
    List<Object[]> returnedQuantities(@Param("invoiceId") Integer invoiceId);

    /** Cash given back to customers during a shift (it leaves the drawer). */
    @Query("""
            SELECT COALESCE(SUM(r.refundAmount), 0) FROM PosReturn r
            WHERE r.shiftId = :shiftId AND r.refundMethod = 'cash'
            """)
    BigDecimal cashRefundsOf(@Param("shiftId") Integer shiftId);

    /** Value of the goods given back during a shift (taken off the shift's sales). */
    @Query("SELECT COALESCE(SUM(r.returnedValue), 0) FROM PosReturn r WHERE r.shiftId = :shiftId")
    BigDecimal returnedValueOf(@Param("shiftId") Integer shiftId);
}
