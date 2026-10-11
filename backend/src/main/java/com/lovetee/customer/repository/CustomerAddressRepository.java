package com.lovetee.customer.repository;

import com.lovetee.customer.entity.CustomerAddress;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface CustomerAddressRepository extends JpaRepository<CustomerAddress, Integer> {

    List<CustomerAddress> findByCustomerIdOrderByIsDefaultDescAddressIdAsc(Long customerId);
}
