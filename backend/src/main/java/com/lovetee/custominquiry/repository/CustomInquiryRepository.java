package com.lovetee.custominquiry.repository;

import com.lovetee.custominquiry.entity.CustomInquiry;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Optional;

public interface CustomInquiryRepository extends JpaRepository<CustomInquiry, Integer>, JpaSpecificationExecutor<CustomInquiry> {

    /** The row locked until the transaction ends: two admins cannot both accept / cancel it. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT i FROM CustomInquiry i WHERE i.inquiryId = :id")
    Optional<CustomInquiry> findForUpdate(@Param("id") Integer id);

    Optional<CustomInquiry> findByInquiryIdAndCustomerId(Integer inquiryId, Long customerId);

    Optional<CustomInquiry> findByCustomerIdAndClientToken(Long customerId, String clientToken);

    Page<CustomInquiry> findByCustomerId(Long customerId, Pageable pageable);

    long countByCustomerIdAndStatus(Long customerId, String status);

    long countByStatus(String status);

    long countByCreatedAtGreaterThanEqual(LocalDateTime from);

    long countByStatusAndCreatedAtBefore(String status, LocalDateTime before);
}
