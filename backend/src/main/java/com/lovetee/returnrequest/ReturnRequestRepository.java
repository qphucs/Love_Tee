package com.lovetee.returnrequest;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;

import java.util.List;
import java.util.Optional;

public interface ReturnRequestRepository extends JpaRepository<ReturnRequest, Integer> {

    List<ReturnRequest> findByInvoiceIdOrderByRequestIdDesc(Integer invoiceId);

    boolean existsByInvoiceIdAndStatus(Integer invoiceId, String status);

    @Query("""
            SELECT r FROM ReturnRequest r
            WHERE (:status IS NULL OR r.status = :status
                   OR (:status = 'open' AND r.status IN ('pending', 'approved')))
              AND (:channel IS NULL OR r.channel = :channel)
              AND (:staffId IS NULL OR r.createdByStaffId = :staffId)
            """)
    Page<ReturnRequest> search(@Param("status") String status, @Param("channel") String channel,
                               @Param("staffId") Integer staffId, Pageable pageable);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT r FROM ReturnRequest r WHERE r.requestId = :id")
    Optional<ReturnRequest> findForUpdate(@Param("id") Integer id);
}
