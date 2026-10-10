package com.lovetee.inventory.service;

import com.lovetee.inventory.entity.StockMovement;
import com.lovetee.inventory.repository.StockMovementRepository;
import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.product.repository.ProductVariantRepository;
import com.lovetee.store.StoreInventory;
import com.lovetee.store.StoreInventoryRepository;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.*;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * A real {@link InventoryService} over in-memory stock rows and movements (mocked repositories), so tests see the
 * stock and the ledger exactly as the service leaves them.
 */
public class InMemoryStock {

    public static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");
    public static final LocalDateTime NOW = LocalDateTime.of(2026, 10, 8, 10, 30, 0);

    public final Map<List<Integer>, StoreInventory> rows = new HashMap<>();
    public final List<StockMovement> movements = new ArrayList<>();
    /** Variants that are discontinued (is_active = 0). */
    public final Set<Long> discontinued = new HashSet<>();
    public final StoreInventoryRepository inventoryRepository = mock(StoreInventoryRepository.class);
    public final StockMovementRepository movementRepository = mock(StockMovementRepository.class);
    public final ProductVariantRepository variantRepository = mock(ProductVariantRepository.class);
    public final InventoryService service;

    public InMemoryStock() {
        when(inventoryRepository.findForUpdate(anyInt(), anyInt()))
                .thenAnswer(call -> Optional.ofNullable(rows.get(List.of(call.getArgument(0), call.getArgument(1)))));
        when(inventoryRepository.findByStoreIdAndVariantId(anyInt(), anyInt()))
                .thenAnswer(call -> Optional.ofNullable(rows.get(List.of(call.getArgument(0), call.getArgument(1)))));
        when(inventoryRepository.save(any(StoreInventory.class))).thenAnswer(call -> {
            StoreInventory row = call.getArgument(0);
            rows.put(List.of(row.getStoreId(), row.getVariantId()), row);
            return row;
        });
        when(movementRepository.save(any(StockMovement.class))).thenAnswer(call -> {
            StockMovement movement = call.getArgument(0);
            movement.setMovementId(movements.size() + 1);
            movements.add(movement);
            return movement;
        });
        when(inventoryRepository.findByVariantIdIn(any())).thenAnswer(call -> {
            java.util.Collection<Integer> ids = call.getArgument(0);
            return rows.values().stream().filter(row -> ids.contains(row.getVariantId())).toList();
        });
        when(movementRepository.findByInvoiceIdOrderByMovementIdAsc(anyInt())).thenAnswer(call -> movements.stream()
                .filter(movement -> Objects.equals(movement.getInvoiceId(), call.getArgument(0))).toList());
        when(variantRepository.findById(anyLong())).thenAnswer(call -> {
            long id = call.getArgument(0);
            return Optional.of(ProductVariant.builder().variantId(id).sku("SKU-" + id).size("M").color("Trắng")
                    .isActive(!discontinued.contains(id))
                    .product(Product.builder().productName("Áo #" + id).build()).build());
        });
        service = new InventoryService(inventoryRepository, movementRepository, variantRepository,
                Clock.fixed(NOW.atZone(VN).toInstant(), VN));
    }

    public InMemoryStock stock(int storeId, int variantId, int quantity) {
        rows.put(List.of(storeId, variantId),
                StoreInventory.builder().storeId(storeId).variantId(variantId).stockQuantity(quantity).build());
        return this;
    }

    public int quantity(int storeId, int variantId) {
        StoreInventory row = rows.get(List.of(storeId, variantId));
        return row == null ? 0 : row.getStockQuantity();
    }
}
