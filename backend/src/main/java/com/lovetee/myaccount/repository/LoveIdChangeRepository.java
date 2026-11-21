package com.lovetee.myaccount.repository;

import com.lovetee.myaccount.entity.LoveIdChange;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;

public interface LoveIdChangeRepository extends JpaRepository<LoveIdChange, Integer> {

    long countByCustomerIdAndChangedAtGreaterThanEqual(Long customerId, LocalDateTime since);
}
