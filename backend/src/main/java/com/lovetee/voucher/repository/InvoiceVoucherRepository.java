package com.lovetee.voucher.repository;

import com.lovetee.voucher.entity.InvoiceVoucher;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface InvoiceVoucherRepository extends JpaRepository<InvoiceVoucher, Integer> {

    @Query("""
            SELECT iv FROM InvoiceVoucher iv JOIN FETCH iv.voucher LEFT JOIN FETCH iv.customerVoucher
            WHERE iv.invoiceId = :invoiceId
            ORDER BY iv.invoiceVoucherId
            """)
    List<InvoiceVoucher> findByInvoiceId(@Param("invoiceId") Integer invoiceId);
}
