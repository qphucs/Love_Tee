package com.lovetee.customer.repository;

import com.lovetee.customer.entity.CustomerProfile;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface CustomerProfileRepository extends JpaRepository<CustomerProfile, Long> {

    Optional<CustomerProfile> findByAccountId(Integer accountId);

    List<CustomerProfile> findByAccountIdIn(java.util.Collection<Integer> accountIds);

    boolean existsByPhone(String phone);

    /** customer_profiles.phone is unique when not null (UX_customer_profiles_phone_not_null). */
    Optional<CustomerProfile> findByPhone(String phone);

    Optional<CustomerProfile> findByCustomerCode(String customerCode);

    /** Ids of customers whose name, phone or customer code contains the keyword (admin searches). */
    @Query("""
            SELECT c.customerId FROM CustomerProfile c
            WHERE ci_ai(c.fullName) LIKE :pattern OR c.phone LIKE :pattern
               OR ci_ai(c.customerCode) LIKE :pattern
            """)
    List<Long> findIdsMatching(@Param("pattern") String pattern);

    /** Customers whose name, phone or customer code contains the pattern (null = all), deleted ones excluded. */
    @Query("""
            SELECT c FROM CustomerProfile c
            WHERE c.deletedAt IS NULL
              AND (:pattern IS NULL OR ci_ai(c.fullName) LIKE :pattern OR c.phone LIKE :pattern
                   OR ci_ai(c.customerCode) LIKE :pattern)
            """)
    org.springframework.data.domain.Page<CustomerProfile> search(@Param("pattern") String pattern,
                                                                 org.springframework.data.domain.Pageable pageable);

    boolean existsByPhoneAndCustomerIdNot(String phone, Long customerId);

    boolean existsByEmail(String email);

    boolean existsByEmailAndCustomerIdNot(String email, Long customerId);

    boolean existsByLoveId(String loveId);

    Optional<CustomerProfile> findByLoveId(String loveId);

    /** Online customers (with an account) that have no ID LoveTee yet (rows created before migration 007). */
    @Query("SELECT c FROM CustomerProfile c WHERE c.accountId IS NOT NULL AND c.loveId IS NULL AND c.deletedAt IS NULL")
    List<CustomerProfile> findOnlineWithoutLoveId();

    /** The profile row locked until the transaction ends; serialises per-customer limits (e.g. open custom inquiries). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM CustomerProfile c WHERE c.customerId = :customerId")
    Optional<CustomerProfile> findForUpdate(@Param("customerId") Long customerId);
}
