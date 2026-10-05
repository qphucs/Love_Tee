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

    Optional<CartItem> findByCustomerIdAndVariant_VariantId(Long customerId, Long variantId);

    Optional<CartItem> findByCustomerIdAndBundle_BundleId(Long customerId, Long bundleId);

    Optional<CartItem> findByCartItemIdAndCustomerId(Long cartItemId, Long customerId);

    @Modifying
    void deleteByCustomerId(Long customerId);

    @Modifying
    void deleteByCartItemIdAndCustomerId(Long cartItemId, Long customerId);
}
