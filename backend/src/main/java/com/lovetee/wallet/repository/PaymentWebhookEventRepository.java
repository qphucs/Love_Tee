package com.lovetee.wallet.repository;

import com.lovetee.wallet.entity.PaymentWebhookEvent;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface PaymentWebhookEventRepository extends JpaRepository<PaymentWebhookEvent, Integer> {

    Optional<PaymentWebhookEvent> findByProviderAndProviderTransactionId(String provider, String providerTransactionId);

    List<PaymentWebhookEvent> findByTopupIdOrderByEventIdAsc(Integer topupId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT e FROM PaymentWebhookEvent e WHERE e.eventId = :eventId")
    Optional<PaymentWebhookEvent> findForUpdate(@Param("eventId") Integer eventId);

    boolean existsByResolutionReference(String resolutionReference);

    /** Transfers still waiting for the admin (see PaymentWebhookEvent.needsResolution). */
    @Query("SELECT COUNT(e) FROM PaymentWebhookEvent e WHERE e.resolution IS NULL AND (e.result = 'unmatched' "
           + "OR (e.result = 'mismatch' AND e.topupId IS NULL AND e.posTransferId IS NULL))")
    long countOpen();

    /**
     * Admin reconciliation: every transfer, or one result (matched | mismatch | late | unmatched), received in
     * [fromTime, toTime); open = only the transfers still waiting for the admin.
     */
    @Query("SELECT e FROM PaymentWebhookEvent e WHERE (:result IS NULL OR e.result = :result) "
           + "AND (:open = false OR (e.resolution IS NULL AND (e.result = 'unmatched' "
           + "OR (e.result = 'mismatch' AND e.topupId IS NULL AND e.posTransferId IS NULL)))) "
           + "AND (:keyword IS NULL OR ci_ai(e.content) LIKE :keyword OR ci_ai(e.providerTransactionId) LIKE :keyword) "
           + "AND e.receivedAt >= :fromTime AND e.receivedAt < :toTime")
    Page<PaymentWebhookEvent> search(@Param("result") String result, @Param("open") boolean open,
                                     @Param("keyword") String keyword,
                                     @Param("fromTime") LocalDateTime fromTime,
                                     @Param("toTime") LocalDateTime toTime, Pageable pageable);
}
