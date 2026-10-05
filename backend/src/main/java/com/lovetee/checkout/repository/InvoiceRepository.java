package com.lovetee.checkout.repository;

import com.lovetee.checkout.entity.Invoice;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface InvoiceRepository extends JpaRepository<Invoice, Long> {

    List<Invoice> findByCustomerIdOrderByCreatedAtDesc(Long customerId);

    Optional<Invoice> findByInvoiceIdAndCustomerId(Long invoiceId, Long customerId);

    Optional<Invoice> findByInvoiceCode(String invoiceCode);
}
