package com.lovetee.checkout.repository;

import com.lovetee.checkout.entity.PaymentTransaction;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface PaymentTransactionRepository extends JpaRepository<PaymentTransaction, Long> {

    /** A bank reference already recorded on a payment (UX_payment_transactions_provider_not_null). */
    boolean existsByProviderTransactionId(String providerTransactionId);
}
