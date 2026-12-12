package com.lovetee.couple.repository;

import com.lovetee.couple.entity.Couple;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface CoupleRepository extends JpaRepository<Couple, Integer>, JpaSpecificationExecutor<Couple> {

    /** Couples together now (status active, paired). */
    List<Couple> findByStatusAndPairedAtNotNull(String status);

    /** Active couples, the longest together first (paired_at oldest first); the ranking takes the first rows. */
    @Query("""
            SELECT c FROM Couple c
            WHERE c.status = 'active' AND c.pairedAt IS NOT NULL
            ORDER BY c.pairedAt ASC, c.coupleId ASC
            """)
    List<Couple> findRankingCandidates(Pageable pageable);

    /** The active couple the customer belongs to, either as owner or as partner. */
    @Query("""
            SELECT c FROM Couple c
            WHERE c.status = 'active'
              AND (c.ownerCustomerId = :customerId OR c.partnerCustomerId = :customerId)
            ORDER BY c.coupleId DESC
            LIMIT 1
            """)
    Optional<Couple> findActiveCoupleOfCustomer(@Param("customerId") Integer customerId);

    /** Invitations sent by the customer and still waiting. */
    @Query("""
            SELECT c FROM Couple c
            WHERE c.status = 'pending' AND c.ownerCustomerId = :customerId
            ORDER BY c.coupleId DESC
            """)
    List<Couple> findPendingOwnedBy(@Param("customerId") Integer customerId);

    /** Invitations sent to the customer and still waiting. */
    @Query("""
            SELECT c FROM Couple c
            WHERE c.status = 'pending' AND c.invitedCustomerId = :customerId
            ORDER BY c.createdAt DESC
            """)
    List<Couple> findInvitationsFor(@Param("customerId") Integer customerId);

    /** Pending invitations sent by or to any of these customers (cancelled when one of them becomes a couple). */
    @Query("""
            SELECT c FROM Couple c
            WHERE c.status = 'pending'
              AND (c.ownerCustomerId IN :customerIds OR c.invitedCustomerId IN :customerIds)
            """)
    List<Couple> findPendingInvolving(@Param("customerIds") Collection<Integer> customerIds);

    /** Invitations past invite_expires_at become expired (job every minute and before every read). */
    @Modifying
    @Query("""
            UPDATE Couple c SET c.status = 'expired', c.updatedAt = :now
            WHERE c.status = 'pending' AND c.inviteExpiresAt <= :now
            """)
    int expirePendingInvitations(@Param("now") LocalDateTime now);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM Couple c WHERE c.coupleId = :coupleId")
    Optional<Couple> findForUpdate(@Param("coupleId") Integer coupleId);

    @Query("SELECT c.coupleId FROM Couple c WHERE c.status = 'active' ORDER BY c.coupleId")
    List<Integer> findActiveIds();
}
