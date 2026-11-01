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

    /** The single line of a variant: the lines of a pair are not mixed with it. */
    Optional<CartItem> findByCustomerIdAndVariant_VariantIdAndPairGroupIdIsNull(Long customerId, Long variantId);

    List<CartItem> findByCustomerIdAndPairGroupId(Long customerId, String pairGroupId);

    List<CartItem> findByCustomerIdAndPairGroupIdIsNotNull(Long customerId);

    Optional<CartItem> findByCartItemIdAndCustomerId(Long cartItemId, Long customerId);

    @Modifying
    void deleteByCustomerId(Long customerId);

    @Modifying
    void deleteByCartItemIdAndCustomerId(Long cartItemId, Long customerId);
}
