package com.lovetee.wallet.repository;

import com.lovetee.wallet.entity.CustomerBankAccount;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface CustomerBankAccountRepository extends JpaRepository<CustomerBankAccount, Integer> {

    /** Linked accounts of a customer: the default first, then the newest. */
    @Query("""
            SELECT b FROM CustomerBankAccount b WHERE b.customerId = :customerId AND b.isActive = true
            ORDER BY b.isDefault DESC, b.createdAt DESC, b.bankAccountId DESC
            """)
    List<CustomerBankAccount> findActive(@Param("customerId") Long customerId);

    @Query("SELECT b FROM CustomerBankAccount b WHERE b.bankAccountId = :id AND b.customerId = :customerId AND b.isActive = true")
    Optional<CustomerBankAccount> findOwnActive(@Param("customerId") Long customerId, @Param("id") Integer id);

    long countByCustomerIdAndIsActiveTrue(Long customerId);

    boolean existsByCustomerIdAndBankCodeAndAccountNumberAndIsActiveTrue(Long customerId, String bankCode, String accountNumber);
}
