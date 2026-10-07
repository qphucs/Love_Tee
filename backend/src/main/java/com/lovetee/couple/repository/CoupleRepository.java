package com.lovetee.couple.repository;

import com.lovetee.couple.entity.Couple;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface CoupleRepository extends JpaRepository<Couple, Integer> {

    /** The active couple the customer belongs to, either as owner or as partner. */
    @Query("""
            SELECT c FROM Couple c
            WHERE c.status = 'active'
              AND (c.ownerCustomerId = :customerId OR c.partnerCustomerId = :customerId)
            ORDER BY c.coupleId DESC
            LIMIT 1
            """)
    Optional<Couple> findActiveCoupleOfCustomer(@Param("customerId") Integer customerId);

    /** Couples the customer belongs to (owner or partner), newest first. */
    @Query("""
            SELECT c FROM Couple c
            WHERE c.ownerCustomerId = :customerId OR c.partnerCustomerId = :customerId
            ORDER BY c.coupleId DESC
            """)
    List<Couple> findAllOfCustomer(@Param("customerId") Integer customerId);
}
