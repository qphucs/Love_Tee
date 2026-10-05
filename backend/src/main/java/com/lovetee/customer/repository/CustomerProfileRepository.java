package com.lovetee.customer.repository;

import com.lovetee.customer.entity.CustomerProfile;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface CustomerProfileRepository extends JpaRepository<CustomerProfile, Long> {

    Optional<CustomerProfile> findByAccountId(Integer accountId);

    boolean existsByPhone(String phone);

    boolean existsByPhoneAndCustomerIdNot(String phone, Long customerId);

    boolean existsByEmail(String email);
}
