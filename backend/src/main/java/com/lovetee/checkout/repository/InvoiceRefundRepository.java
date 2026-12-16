package com.lovetee.checkout.repository;

import com.lovetee.checkout.entity.InvoiceRefund;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface InvoiceRefundRepository extends JpaRepository<InvoiceRefund, Integer> {

    List<InvoiceRefund> findByInvoiceIdOrderByRefundIdAsc(Long invoiceId);

    boolean existsByTransferReference(String transferReference);

    long countByStatus(String status);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT r FROM InvoiceRefund r WHERE r.refundId = :refundId")
    Optional<InvoiceRefund> findForUpdate(@Param("refundId") Integer refundId);

    /** Admin list: one status (or all), newest first given by the pageable. */
    @Query("SELECT r FROM InvoiceRefund r WHERE (:status IS NULL OR r.status = :status)")
    Page<InvoiceRefund> search(@Param("status") String status, Pageable pageable);
}
