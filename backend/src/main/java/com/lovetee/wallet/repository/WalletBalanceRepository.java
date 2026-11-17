package com.lovetee.wallet.repository;

import com.lovetee.customer.entity.CustomerProfile;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.Optional;

/**
 * customer_profiles.wallet_balance, read and written only by WalletService. Plain SQL so the value always comes from
 * the database (never from an entity already loaded in the session) and the row stays locked until the transaction ends.
 */
public interface WalletBalanceRepository extends Repository<CustomerProfile, Long> {

    /** The balance with the profile row locked (UPDLOCK): every wallet change of this customer waits for this one. */
    @Query(value = "SELECT wallet_balance FROM customer_profiles WITH (UPDLOCK, ROWLOCK) WHERE customer_id = :customerId",
            nativeQuery = true)
    Optional<BigDecimal> lockBalance(@Param("customerId") Long customerId);

    @Query(value = "SELECT wallet_balance FROM customer_profiles WHERE customer_id = :customerId", nativeQuery = true)
    Optional<BigDecimal> balance(@Param("customerId") Long customerId);

    @Modifying
    @Query(value = "UPDATE customer_profiles SET wallet_balance = :balance WHERE customer_id = :customerId", nativeQuery = true)
    int setBalance(@Param("customerId") Long customerId, @Param("balance") BigDecimal balance);
}
