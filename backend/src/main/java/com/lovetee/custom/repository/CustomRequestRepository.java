package com.lovetee.custom.repository;

import com.lovetee.custom.entity.CustomRequest;
import com.lovetee.custom.entity.CustomRequestStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface CustomRequestRepository extends JpaRepository<CustomRequest, Long>, JpaSpecificationExecutor<CustomRequest> {

    /** The request row locked until the transaction ends: concurrent status changes / invoices wait. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT r FROM CustomRequest r WHERE r.customRequestId = :id")
    Optional<CustomRequest> findForUpdate(@Param("id") Long id);

    Optional<CustomRequest> findByCustomRequestIdAndCustomerId(Long customRequestId, Long customerId);

    long countByCustomerIdAndStatusIn(Long customerId, Collection<CustomRequestStatus> statuses);

    Page<CustomRequest> findByCustomerId(Long customerId, Pageable pageable);

    Page<CustomRequest> findByCustomerIdAndStatusIn(Long customerId, Collection<CustomRequestStatus> statuses, Pageable pageable);

    /**
     * Highest numeric suffix of the request codes starting with the prefix (e.g. "REQ20261007"),
     * read with UPDLOCK/HOLDLOCK so concurrent creations get different codes.
     */
    @Query(value = """
            SELECT MAX(CAST(SUBSTRING(request_code, LEN(:prefix) + 1, 18) AS BIGINT))
            FROM custom_requests WITH (UPDLOCK, HOLDLOCK)
            WHERE request_code LIKE :prefix + '%'
              AND LEN(request_code) > LEN(:prefix)
              AND SUBSTRING(request_code, LEN(:prefix) + 1, 18) NOT LIKE '%[^0-9]%'
            """, nativeQuery = true)
    Long findMaxCodeNumber(@Param("prefix") String prefix);

    /** Approved requests whose quote has expired and that have no invoice in effect. */
    @Query(value = """
            SELECT cr.custom_request_id
            FROM custom_requests cr
            LEFT JOIN invoices i ON i.invoice_id = cr.invoice_id
            WHERE cr.status = 'approved'
              AND cr.quote_expires_at < :now
              AND (cr.invoice_id IS NULL OR i.invoice_status IN ('cancelled', 'refunded'))
            """, nativeQuery = true)
    List<Long> findExpirableIds(@Param("now") LocalDateTime now);

    /** Rows of [status, count]. */
    @Query(value = "SELECT status, COUNT(*) FROM custom_requests GROUP BY status", nativeQuery = true)
    List<Object[]> countByStatus();

    /** Approved requests the customer has not ordered yet (no invoice in effect). */
    @Query(value = """
            SELECT COUNT(*)
            FROM custom_requests cr
            LEFT JOIN invoices i ON i.invoice_id = cr.invoice_id
            WHERE cr.status = 'approved'
              AND (cr.invoice_id IS NULL OR i.invoice_status IN ('cancelled', 'refunded'))
            """, nativeQuery = true)
    long countApprovedAwaitingInvoice();

    /** Approved requests whose invoice is confirmed (or further): printing can start. */
    @Query(value = """
            SELECT COUNT(*)
            FROM custom_requests cr
            JOIN invoices i ON i.invoice_id = cr.invoice_id
            WHERE cr.status = 'approved'
              AND i.invoice_status IN ('confirmed', 'processing', 'shipping', 'completed')
            """, nativeQuery = true)
    long countReadyToPrint();

    /** Number of invoice lines that sell this shirt (such an item must not be removed). */
    @Query("SELECT COUNT(d) FROM InvoiceDetail d WHERE d.customRequestItemId = :itemId")
    long countInvoiceLinesOfItem(@Param("itemId") Long itemId);
}
