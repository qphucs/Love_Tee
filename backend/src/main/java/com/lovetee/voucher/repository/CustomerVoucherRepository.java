package com.lovetee.voucher.repository;

import com.lovetee.voucher.entity.CustomerVoucher;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface CustomerVoucherRepository extends JpaRepository<CustomerVoucher, Integer> {
    List<CustomerVoucher> findByCustomerIdAndStatus(Integer customerId, String status);
    List<CustomerVoucher> findByCustomerId(Integer customerId);
}
