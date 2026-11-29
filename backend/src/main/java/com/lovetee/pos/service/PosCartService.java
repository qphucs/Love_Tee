package com.lovetee.pos.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.inventory.repository.InventoryRepository;
import com.lovetee.inventory.service.InventoryService;
import com.lovetee.pos.dto.PosDtos.OrderItem;
import com.lovetee.pos.dto.PosDtos.OrderRequest;
import com.lovetee.product.repository.ProductVariantRepository;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.staff.StaffAccessService;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.*;

@Service
@RequiredArgsConstructor
@Transactional
public class PosCartService {
    private final NamedParameterJdbcTemplate jdbc;
    private final InventoryRepository inventory;
    private final InventoryService stock;
    private final ProductVariantRepository variants;
    private final StaffAccessService access;

    private Map<String, Object> params(AuthenticatedUser user, String id) {
        if (id == null || !id.matches("[A-Za-z0-9_-]{1,80}")) throw new BadRequestException("Mã giỏ hàng không hợp lệ");
        return Map.of("account", user.accountId(), "cart", id);
    }

    private boolean lock(Map<String, Object> p) {
        var rows = jdbc.query("SELECT paid FROM pos_carts WITH (UPDLOCK,HOLDLOCK) WHERE account_id=:account AND cart_id=:cart",
                p, (rs,n) -> rs.getBoolean(1));
        if (rows.isEmpty()) jdbc.update("INSERT INTO pos_carts(account_id,cart_id) VALUES (:account,:cart)", p);
        return !rows.isEmpty() && rows.get(0);
    }

    @Transactional(readOnly=true)
    public Map<Integer,Integer> held(AuthenticatedUser user, String id) {
        if (id == null) return Map.of();
        Map<Integer,Integer> result = new TreeMap<>();
        jdbc.query("SELECT variant_id,quantity FROM pos_cart_items WHERE account_id=:account AND cart_id=:cart",
                params(user,id), rs -> { result.put(rs.getInt(1),rs.getInt(2)); });
        return result;
    }

    static Map<Integer,Integer> quantities(List<OrderItem> items) {
        if (items == null || items.size() > 100) throw new BadRequestException("Giỏ hàng không hợp lệ");
        Map<Integer,Integer> result = new TreeMap<>();
        for (OrderItem item : items) {
            if (item == null || item.getVariantId() == null || item.getQuantity() == null
                    || item.getQuantity() < 1 || item.getQuantity() > 999) throw new BadRequestException("Số lượng phải từ 1 đến 999");
            int total = result.getOrDefault(item.getVariantId(),0) + item.getQuantity();
            if (total > 999) throw new BadRequestException("Mỗi biến thể tối đa 999 sản phẩm");
            result.put(item.getVariantId(),total);
        }
        return result;
    }

    // Cart lock first, then all affected inventory rows in ascending order. Readers sum items, not parent carts.
    public void update(AuthenticatedUser user, String id, List<OrderItem> items) {
        access.sellerOf(user);
        Map<Integer,Integer> next = quantities(items);
        var p = params(user,id);
        if (lock(p)) {
            if (next.isEmpty()) return;
            throw new ConflictException("Đơn này đã thanh toán, hãy đóng đơn và tạo đơn mới");
        }
        var expiryParams = new HashMap<String, Object>(p);
        expiryParams.put("active", next.isEmpty() ? 0 : 1);
        jdbc.update("UPDATE pos_carts SET expires_at=CASE WHEN :active=0 THEN SYSUTCDATETIME() WHEN expires_at<=SYSUTCDATETIME() OR NOT EXISTS (SELECT 1 FROM pos_cart_items ci WHERE ci.account_id=pos_carts.account_id AND ci.cart_id=pos_carts.cart_id) THEN DATEADD(MINUTE,15,SYSUTCDATETIME()) ELSE expires_at END WHERE account_id=:account AND cart_id=:cart",
                expiryParams);
        Set<Integer> ids = new TreeSet<>(held(user,id).keySet());
        ids.addAll(next.keySet());
        ids.forEach(inventory::findForUpdate);
        clear(p);
        for (int variant : next.keySet()) {
            boolean active = variants.findById((long) variant).map(v -> Boolean.TRUE.equals(v.getIsActive())
                    && v.getProduct() != null && Boolean.TRUE.equals(v.getProduct().getIsActive())
                    && v.getProduct().getDeletedAt() == null).orElse(false);
            if (!active) throw new ConflictException("Sản phẩm #" + variant + " không còn bán");
        }
        stock.lockAvailable(next); // own previous hold removed; any failure rolls it back
        next.forEach((variant,quantity) -> {
            var row = new HashMap<String,Object>(p);
            row.put("variant",variant); row.put("quantity",quantity);
            jdbc.update("INSERT INTO pos_cart_items(account_id,cart_id,variant_id,quantity) VALUES (:account,:cart,:variant,:quantity)",row);
        });
    }

    // Runs in the checkout transaction: failed payment restores holds; a paid cart cannot be paid twice.
    public void consume(AuthenticatedUser user, OrderRequest request) {
        var wanted = quantities(request.getItems());
        if (request.getCartId() == null) {
            for (var item : wanted.entrySet()) {
                int onHand = inventory.findForUpdate(item.getKey()).map(i -> i.getStockQuantity()).orElse(0);
                int held = jdbc.queryForObject("SELECT COALESCE(SUM(quantity),0) FROM pos_cart_items WHERE variant_id=:id",
                        Map.of("id",item.getKey()),Integer.class);
                if (item.getValue() > onHand - held) throw new ConflictException("Không đủ hàng có thể bán cho sản phẩm #" + item.getKey());
            }
            return;
        }
        var p = params(user,request.getCartId());
        if (lock(p)) throw new ConflictException("Đơn này đã thanh toán");
        Integer expired = jdbc.queryForObject("SELECT CASE WHEN expires_at<=SYSUTCDATETIME() THEN 1 ELSE 0 END FROM pos_carts WHERE account_id=:account AND cart_id=:cart",
                p, Integer.class);
        if (Integer.valueOf(1).equals(expired)) throw new ConflictException("Hóa đơn chờ đã hết hạn, vui lòng tạo hóa đơn mới");
        var current = held(user,request.getCartId());
        if (!current.equals(wanted)) throw new ConflictException("Giỏ hàng đã thay đổi, vui lòng cập nhật giỏ trước khi thanh toán");
        wanted.keySet().forEach(inventory::findForUpdate);
        clear(p);
        stock.lockAvailable(wanted);
        jdbc.update("UPDATE pos_carts SET paid=1 WHERE account_id=:account AND cart_id=:cart",p);
    }

    private void clear(Map<String,Object> p) {
        jdbc.update("DELETE FROM pos_cart_items WHERE account_id=:account AND cart_id=:cart",p);
    }

    /** Releases inventory held by counter tabs that have expired, even after the cashier closes the browser. */
    public int expireOverdue() {
        return jdbc.update("DELETE FROM pos_cart_items WHERE EXISTS (SELECT 1 FROM pos_carts c WHERE c.account_id=pos_cart_items.account_id AND c.cart_id=pos_cart_items.cart_id AND c.paid=0 AND c.expires_at<=SYSUTCDATETIME())", Map.of());
    }
}
