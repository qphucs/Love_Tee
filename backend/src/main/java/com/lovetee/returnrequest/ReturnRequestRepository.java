package com.lovetee.returnrequest;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface ReturnRequestRepository extends JpaRepository<ReturnRequest, Integer> {

    List<ReturnRequest> findByInvoiceIdOrderByRequestIdDesc(Integer invoiceId);

    boolean existsByInvoiceIdAndStatus(Integer invoiceId, String status);

    @Query("SELECT r FROM ReturnRequest r WHERE (:status IS NULL OR r.status = :status)")
    Page<ReturnRequest> search(@Param("status") String status, Pageable pageable);
}
