package com.lovetee.pos.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.inventory.repository.InventoryRepository;
import com.lovetee.inventory.service.InventoryService;
import com.lovetee.pos.dto.PosDtos.OrderItem;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.staff.StaffAccessService;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.Map;
import java.util.TreeSet;
import java.util.TreeMap;

/** Temporary inventory holds for unpaid counter carts. A stale browser cart releases itself after 30 minutes. */
@Service
@RequiredArgsConstructor
public class PosCartReservationService {

    private static final int CART_ID_MAX_LENGTH = 80;
    private static final int HOLD_MINUTES = 30;

    private final StaffAccessService staffAccessService;
    private final InventoryService inventoryService;
    private final InventoryRepository inventoryRepository;
    private final NamedParameterJdbcTemplate jdbc;
    private final Clock clock;

    @Transactional
    public void replace(AuthenticatedUser user, String cartId, java.util.List<OrderItem> items) {
        int staffId = staffAccessService.sellerOf(user).staffId();
        validateCartId(cartId);
        Map<Integer, Integer> quantities = new TreeMap<>();
        if (items != null) {
            for (OrderItem item : items) {
                if (item == null || item.getVariantId() == null || item.getQuantity() == null || item.getQuantity() < 1) {
                    throw new BadRequestException("Sản phẩm hoặc số lượng trong giỏ không hợp lệ");
                }
                quantities.merge(item.getVariantId(), item.getQuantity(), Integer::sum);
            }
        }
        if (quantities.size() > 100 || quantities.values().stream().anyMatch(quantity -> quantity > 999)) {
            throw new BadRequestException("Giỏ hàng vượt quá giới hạn cho phép");
        }

        delete(staffId, cartId);
        inventoryService.lockAvailable(quantities);
        LocalDateTime expiresAt = LocalDateTime.now(clock).plusMinutes(HOLD_MINUTES);
        quantities.forEach((variantId, quantity) -> jdbc.update("""
                INSERT INTO pos_cart_reservations (seller_staff_id, cart_id, variant_id, quantity, expires_at, updated_at)
                VALUES (:staffId, :cartId, :variantId, :quantity, :expiresAt, SYSDATETIME())
                """, new MapSqlParameterSource().addValue("staffId", staffId).addValue("cartId", cartId)
                .addValue("variantId", variantId).addValue("quantity", quantity).addValue("expiresAt", expiresAt)));
    }

    /** Releases the hold then locks inventory rows in the same order used by reserve, through transaction commit. */
    @Transactional
    public void releaseForCheckout(AuthenticatedUser user, String cartId, Collection<Integer> variantIds) {
        int staffId = staffAccessService.sellerOf(user).staffId();
        if (cartId == null || cartId.isBlank()) return;
        validateCartId(cartId);
        delete(staffId, cartId);
        new TreeSet<>(variantIds).forEach(id -> inventoryRepository.findForUpdate(id));
    }

    @Transactional
    public void release(AuthenticatedUser user, String cartId) {
        int staffId = staffAccessService.sellerOf(user).staffId();
        validateCartId(cartId);
        delete(staffId, cartId);
    }

    private void delete(int staffId, String cartId) {
        jdbc.update("DELETE FROM pos_cart_reservations WHERE seller_staff_id = :staffId AND cart_id = :cartId",
                new MapSqlParameterSource().addValue("staffId", staffId).addValue("cartId", cartId));
    }

    private static void validateCartId(String cartId) {
        if (cartId == null || cartId.isBlank() || cartId.length() > CART_ID_MAX_LENGTH) {
            throw new BadRequestException("Mã giỏ hàng không hợp lệ");
        }
    }
}
