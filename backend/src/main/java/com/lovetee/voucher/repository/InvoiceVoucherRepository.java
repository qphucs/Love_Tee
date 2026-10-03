package com.lovetee.voucher.repository;

import com.lovetee.voucher.entity.InvoiceVoucher;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface InvoiceVoucherRepository extends JpaRepository<InvoiceVoucher, Integer> {
}
