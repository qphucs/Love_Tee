package com.lovetee.wallet.repository;

import com.lovetee.wallet.entity.PaymentWebhookEvent;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PaymentWebhookEventRepository extends JpaRepository<PaymentWebhookEvent, Integer> {

    Optional<PaymentWebhookEvent> findByProviderAndProviderTransactionId(String provider, String providerTransactionId);

    List<PaymentWebhookEvent> findByTopupIdOrderByEventIdAsc(Integer topupId);

    /** Admin reconciliation: every transfer, or one result (matched | mismatch | late | unmatched). */
    @Query("SELECT e FROM PaymentWebhookEvent e WHERE (:result IS NULL OR e.result = :result)")
    Page<PaymentWebhookEvent> search(@Param("result") String result, Pageable pageable);
}
