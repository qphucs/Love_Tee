package com.lovetee.couple.repository;

import com.lovetee.couple.entity.Couple;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface CoupleRepository extends JpaRepository<Couple, Integer>, JpaSpecificationExecutor<Couple> {

    /** The active couple the customer belongs to, either as owner or as partner. */
    @Query("""
            SELECT c FROM Couple c
            WHERE c.status = 'active'
              AND (c.ownerCustomerId = :customerId OR c.partnerCustomerId = :customerId)
            ORDER BY c.coupleId DESC
            LIMIT 1
            """)
    Optional<Couple> findActiveCoupleOfCustomer(@Param("customerId") Integer customerId);

    /** Pending couples (sent invitations) owned by the customer. */
    @Query("""
            SELECT c FROM Couple c
            WHERE c.status = 'pending' AND c.ownerCustomerId = :customerId
            ORDER BY c.coupleId DESC
            """)
    List<Couple> findPendingOwnedBy(@Param("customerId") Integer customerId);

    /** Pending couples whose invitation was sent to the customer. */
    @Query("""
            SELECT c FROM Couple c
            WHERE c.status = 'pending' AND c.invitedPartnerCustomerId = :customerId
            ORDER BY c.invitedAt DESC
            """)
    List<Couple> findInvitationsFor(@Param("customerId") Integer customerId);

    /**
     * Latest couple these two people formed before (in either role) and left: restored instead of starting
     * again from day 0 when they pair up again.
     */
    @Query("""
            SELECT c FROM Couple c
            WHERE c.status = 'archived' AND c.partnerCustomerId IS NOT NULL
              AND ((c.ownerCustomerId = :first AND c.partnerCustomerId = :second)
                OR (c.ownerCustomerId = :second AND c.partnerCustomerId = :first))
            ORDER BY c.coupleId DESC
            LIMIT 1
            """)
    Optional<Couple> findArchivedPair(@Param("first") Integer first, @Param("second") Integer second);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM Couple c WHERE c.coupleId = :coupleId")
    Optional<Couple> findForUpdate(@Param("coupleId") Integer coupleId);

    @Query("SELECT c.coupleId FROM Couple c WHERE c.status = 'active' ORDER BY c.coupleId")
    List<Integer> findActiveIds();
}
