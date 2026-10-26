package com.lovetee.checkout.repository;

import com.lovetee.checkout.entity.Invoice;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface InvoiceRepository extends JpaRepository<Invoice, Long>, JpaSpecificationExecutor<Invoice> {

    List<Invoice> findByCustomerIdOrderByCreatedAtDesc(Long customerId);

    Optional<Invoice> findByInvoiceIdAndCustomerId(Long invoiceId, Long customerId);

    Optional<Invoice> findByInvoiceCode(String invoiceCode);

    /** The invoice row locked until the transaction ends, so two status changes cannot run at once. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT i FROM Invoice i WHERE i.invoiceId = :invoiceId")
    Optional<Invoice> findForUpdate(@Param("invoiceId") Long invoiceId);

    /**
     * Highest numeric suffix of the invoice codes starting with the prefix (e.g. "INV20261007"),
     * read with UPDLOCK/HOLDLOCK so concurrent transactions wait instead of generating the same code.
     */
    @Query(value = """
            SELECT MAX(CAST(SUBSTRING(invoice_code, LEN(:prefix) + 1, 18) AS BIGINT))
            FROM invoices WITH (UPDLOCK, HOLDLOCK)
            WHERE invoice_code LIKE :prefix + '%'
              AND LEN(invoice_code) > LEN(:prefix)
              AND SUBSTRING(invoice_code, LEN(:prefix) + 1, 18) NOT LIKE '%[^0-9]%'
            """, nativeQuery = true)
    Long findMaxCodeNumber(@Param("prefix") String prefix);
}
