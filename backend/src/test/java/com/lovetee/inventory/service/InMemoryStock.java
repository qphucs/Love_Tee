package com.lovetee.inventory.service;

import com.lovetee.inventory.entity.Inventory;
import com.lovetee.inventory.entity.StockMovement;
import com.lovetee.inventory.repository.InventoryRepository;
import com.lovetee.inventory.repository.StockMovementRepository;
import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.product.repository.ProductVariantRepository;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.*;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * A real {@link InventoryService} over in-memory stock rows (one per variant: one shop, one stock), movements and
 * quantities held by pending online orders (mocked repositories), so tests see the stock and the ledger exactly as the
 * service leaves them.
 */
public class InMemoryStock {

    public static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");
    public static final LocalDateTime NOW = LocalDateTime.of(2026, 10, 8, 10, 30, 0);

    public final Map<Integer, Inventory> rows = new HashMap<>();
    public final List<StockMovement> movements = new ArrayList<>();
    /** Quantity per variant held by online orders waiting for confirmation. */
    public final Map<Integer, Integer> reserved = new HashMap<>();
    /** Variants that are discontinued (is_active = 0). */
    public final Set<Long> discontinued = new HashSet<>();
    public final InventoryRepository inventoryRepository = mock(InventoryRepository.class);
    public final StockMovementRepository movementRepository = mock(StockMovementRepository.class);
    public final ProductVariantRepository variantRepository = mock(ProductVariantRepository.class);
    public final InventoryService service;

    public InMemoryStock() {
        when(inventoryRepository.findForUpdate(anyInt())).thenAnswer(call -> Optional.ofNullable(rows.get(call.<Integer>getArgument(0))));
        when(inventoryRepository.findByVariantId(anyInt())).thenAnswer(call -> Optional.ofNullable(rows.get(call.<Integer>getArgument(0))));
        when(inventoryRepository.save(any(Inventory.class))).thenAnswer(call -> {
            Inventory row = call.getArgument(0);
            rows.put(row.getVariantId(), row);
            return row;
        });
        when(inventoryRepository.findByVariantIdIn(any())).thenAnswer(call -> {
            Collection<Integer> ids = call.getArgument(0);
            return rows.values().stream().filter(row -> ids.contains(row.getVariantId())).toList();
        });
        when(inventoryRepository.reservedByVariantIds(any())).thenAnswer(call -> {
            Collection<Integer> ids = call.getArgument(0);
            return reserved.entrySet().stream().filter(entry -> ids.contains(entry.getKey()))
                    .map(entry -> new Object[]{entry.getKey(), entry.getValue()}).toList();
        });
        when(movementRepository.save(any(StockMovement.class))).thenAnswer(call -> {
            StockMovement movement = call.getArgument(0);
            movement.setMovementId(movements.size() + 1);
            movements.add(movement);
            return movement;
        });
        when(movementRepository.findByInvoiceIdOrderByMovementIdAsc(anyInt())).thenAnswer(call -> movements.stream()
                .filter(movement -> Objects.equals(movement.getInvoiceId(), call.getArgument(0))).toList());
        when(variantRepository.findById(anyLong())).thenAnswer(call -> {
            long id = call.getArgument(0);
            return Optional.of(ProductVariant.builder().variantId(id).sku("SKU-" + id).size("M").color("Trắng")
                    .isActive(!discontinued.contains(id))
                    .product(Product.builder().productName("Áo #" + id).isActive(true).build()).build());
        });
        service = new InventoryService(inventoryRepository, movementRepository, variantRepository,
                Clock.fixed(NOW.atZone(VN).toInstant(), VN));
    }

    public InMemoryStock stock(int variantId, int quantity) {
        rows.put(variantId, Inventory.builder().variantId(variantId).stockQuantity(quantity).build());
        return this;
    }

    /** Online orders waiting for confirmation hold this quantity of the variant. */
    public InMemoryStock reserve(int variantId, int quantity) {
        reserved.merge(variantId, quantity, Integer::sum);
        return this;
    }

    public int quantity(int variantId) {
        Inventory row = rows.get(variantId);
        return row == null ? 0 : row.getStockQuantity();
    }

    /** stock_quantity = SUM(change_qty) for this variant (when every unit came in through the ledger). */
    public int ledgerTotal(int variantId) {
        return movements.stream().filter(movement -> movement.getVariantId() == variantId)
                .mapToInt(StockMovement::getChangeQty).sum();
    }
}
