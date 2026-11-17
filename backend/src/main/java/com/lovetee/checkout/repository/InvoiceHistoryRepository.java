package com.lovetee.checkout.repository;

import com.lovetee.checkout.entity.InvoiceHistory;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface InvoiceHistoryRepository extends JpaRepository<InvoiceHistory, Long> {

    List<InvoiceHistory> findByInvoiceIdOrderByCreatedAtAscHistoryIdAsc(Long invoiceId);
}
