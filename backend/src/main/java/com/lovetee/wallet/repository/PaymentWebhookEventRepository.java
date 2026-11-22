package com.lovetee.wallet.repository;

import com.lovetee.wallet.entity.PaymentWebhookEvent;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface PaymentWebhookEventRepository extends JpaRepository<PaymentWebhookEvent, Integer> {

    Optional<PaymentWebhookEvent> findByProviderAndProviderTransactionId(String provider, String providerTransactionId);

    List<PaymentWebhookEvent> findByTopupIdOrderByEventIdAsc(Integer topupId);

    /**
     * Admin reconciliation: every transfer, or one result (matched | mismatch | late | unmatched), received in
     * [fromTime, toTime) (open ends are DateRanges.OPEN_START / OPEN_END).
     */
    @Query("SELECT e FROM PaymentWebhookEvent e WHERE (:result IS NULL OR e.result = :result) "
           + "AND (:keyword IS NULL OR ci_ai(e.content) LIKE :keyword OR ci_ai(e.providerTransactionId) LIKE :keyword) "
           + "AND e.receivedAt >= :fromTime AND e.receivedAt < :toTime")
    Page<PaymentWebhookEvent> search(@Param("result") String result, @Param("keyword") String keyword,
                                     @Param("fromTime") LocalDateTime fromTime,
                                     @Param("toTime") LocalDateTime toTime, Pageable pageable);
}
