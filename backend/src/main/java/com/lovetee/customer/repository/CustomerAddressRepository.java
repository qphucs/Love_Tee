package com.lovetee.customer.repository;

import com.lovetee.customer.entity.CustomerAddress;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface CustomerAddressRepository extends JpaRepository<CustomerAddress, Integer> {

    /** Active addresses, default first, then the most recently changed (address book, admin customer detail). */
    @Query("""
            SELECT a FROM CustomerAddress a
            WHERE a.customerId = :customerId AND a.isActive = true
            ORDER BY a.isDefault DESC, a.updatedAt DESC, a.addressId DESC
            """)
    List<CustomerAddress> findActive(@Param("customerId") Long customerId);

    /** An address of this customer (another customer's address answers "not found"). */
    @Query("SELECT a FROM CustomerAddress a WHERE a.addressId = :addressId AND a.customerId = :customerId AND a.isActive = true")
    Optional<CustomerAddress> findOwnActive(@Param("addressId") Integer addressId, @Param("customerId") Long customerId);

    long countByCustomerIdAndIsActiveTrue(Long customerId);
}
