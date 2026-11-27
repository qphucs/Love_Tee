package com.lovetee.cart.repository;

import com.lovetee.cart.entity.CartItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface CartItemRepository extends JpaRepository<CartItem, Long> {

    List<CartItem> findByCustomerIdOrderByUpdatedAtDesc(Long customerId);

    /** The single line of a variant (one line per variant bought on its own). */
    Optional<CartItem> findByCustomerIdAndVariant_VariantIdAndPairGroupIdIsNull(Long customerId, Long variantId);

    /** The two lines of a pair. */
    List<CartItem> findByCustomerIdAndPairGroupId(Long customerId, String pairGroupId);

    /** Every pair line of the cart. */
    List<CartItem> findByCustomerIdAndPairGroupIdIsNotNull(Long customerId);

    Optional<CartItem> findByCartItemIdAndCustomerId(Long cartItemId, Long customerId);

    @Modifying
    void deleteByCustomerId(Long customerId);

    @Modifying
    void deleteByCartItemIdAndCustomerId(Long cartItemId, Long customerId);
}
