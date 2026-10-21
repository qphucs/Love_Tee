package com.lovetee.wallet.repository;

import com.lovetee.wallet.entity.PaymentWebhookEvent;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PaymentWebhookEventRepository extends JpaRepository<PaymentWebhookEvent, Integer> {

    Optional<PaymentWebhookEvent> findByProviderAndProviderTransactionId(String provider, String providerTransactionId);

    List<PaymentWebhookEvent> findByTopupIdOrderByEventIdAsc(Integer topupId);
}
