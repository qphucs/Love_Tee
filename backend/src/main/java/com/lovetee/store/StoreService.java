package com.lovetee.store;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.Paging;
import com.lovetee.store.dto.StoreDtos.StoreRequest;
import com.lovetee.store.dto.StoreDtos.StoreResponse;
import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

/**
 * Stores and warehouses (admin). Nothing is deleted: a store is turned off (is_active = 0).
 * Rules: exactly one active warehouse (the stock of the online shop: it cannot be turned off or made a store, a second
 * one is refused); a store with active staff or an open POS shift cannot be turned off; names are unique.
 * The code is generated: CH + store id (CH004); the codes of older stores (ST-HN-01) are kept.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class StoreService {

    private final StoreRepository storeRepository;
    private final NamedParameterJdbcTemplate jdbc;

    private record Usage(long activeStaff, long openShifts, long skuInStock, long units) {
        static final Usage NONE = new Usage(0, 0, 0, 0);
    }

    /** Stores for the drop-down lists: active ones, or all of them (history filters). */
    @Transactional(readOnly = true)
    public List<StoreResponse> list(boolean includeInactive) {
        List<Store> stores = includeInactive ? storeRepository.findAllByOrderByIsActiveDescStoreNameAsc()
                : storeRepository.findByIsActiveTrue();
        Map<Integer, Usage> usage = usageOf(stores);
        return stores.stream().map(store -> toResponse(store, usage)).toList();
    }

    /** status: active | inactive; type: warehouse | store; sort: code | name | createdAt with ,asc / ,desc. */
    @Transactional(readOnly = true)
    public PageResponse<StoreResponse> search(String keyword, String status, String type, String sort, int page, int size) {
        Specification<Store> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (keyword != null && !keyword.isBlank()) {
                String pattern = "%" + keyword.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(cb.like(cb.lower(root.get("storeCode")), pattern),
                        cb.like(cb.lower(root.get("storeName")), pattern),
                        cb.like(cb.lower(root.get("address")), pattern),
                        cb.like(root.get("phone"), pattern)));
            }
            if ("active".equalsIgnoreCase(status)) {
                predicates.add(cb.isTrue(root.get("isActive")));
            } else if ("inactive".equalsIgnoreCase(status)) {
                predicates.add(cb.isFalse(root.get("isActive")));
            }
            if ("warehouse".equalsIgnoreCase(type)) {
                predicates.add(cb.isTrue(root.get("isWarehouse")));
            } else if ("store".equalsIgnoreCase(type)) {
                predicates.add(cb.isFalse(root.get("isWarehouse")));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
        Page<Store> result = storeRepository.findAll(spec, Paging.of(page, size, sortOf(sort)));
        Map<Integer, Usage> usage = usageOf(result.getContent());
        return PageResponse.from(result, store -> toResponse(store, usage));
    }

    @Transactional(readOnly = true)
    public StoreResponse get(Integer storeId) {
        Store store = find(storeId);
        return toResponse(store, usageOf(List.of(store)));
    }

    public StoreResponse create(StoreRequest request) {
        String name = request.getStoreName().trim();
        if (storeRepository.existsByStoreNameIgnoreCase(name)) {
            throw new ConflictException("Đã có cửa hàng/kho tên \"" + name + "\"");
        }
        boolean warehouse = Boolean.TRUE.equals(request.getIsWarehouse());
        if (warehouse) {
            ensureNoOtherActiveWarehouse(null);
        }
        Store store = Store.builder()
                // a unique placeholder until the id is known (store_code is NOT NULL and UNIQUE)
                .storeCode("TMP" + UUID.randomUUID().toString().replace("-", "").substring(0, 16))
                .storeName(name)
                .phone(blankToNull(request.getPhone()))
                .address(request.getAddress().trim())
                .isWarehouse(warehouse)
                .isActive(true)
                .build();
        store = storeRepository.saveAndFlush(store);
        store.setStoreCode(nextCode(store.getStoreId()));
        store = storeRepository.saveAndFlush(store);
        return toResponse(store, Map.of());
    }

    public StoreResponse update(Integer storeId, StoreRequest request) {
        Store store = find(storeId);
        String name = request.getStoreName().trim();
        if (storeRepository.existsByStoreNameIgnoreCaseAndStoreIdNot(name, storeId)) {
            throw new ConflictException("Đã có cửa hàng/kho tên \"" + name + "\"");
        }
        boolean warehouse = request.getIsWarehouse() == null ? store.getIsWarehouse() : request.getIsWarehouse();
        if (Boolean.TRUE.equals(store.getIsActive()) && warehouse != store.getIsWarehouse()) {
            if (warehouse) {
                ensureNoOtherActiveWarehouse(storeId);
            } else {
                throw new ConflictException("\"" + store.getStoreName() + "\" là kho tổng đang hoạt động duy nhất (dùng cho "
                        + "đơn online), không thể chuyển thành cửa hàng. Muốn đổi địa điểm kho, hãy sửa thông tin kho này");
            }
        }
        store.setStoreName(name);
        store.setPhone(blankToNull(request.getPhone()));
        store.setAddress(request.getAddress().trim());
        store.setIsWarehouse(warehouse);
        store = storeRepository.saveAndFlush(store);
        return get(store.getStoreId());
    }

    public StoreResponse setStatus(Integer storeId, boolean active) {
        Store store = find(storeId);
        if (active == Boolean.TRUE.equals(store.getIsActive())) {
            return get(storeId);
        }
        if (active) {
            if (Boolean.TRUE.equals(store.getIsWarehouse())) {
                ensureNoOtherActiveWarehouse(storeId);
            }
        } else {
            if (Boolean.TRUE.equals(store.getIsWarehouse())) {
                throw new ConflictException("Không thể tắt kho tổng \"" + store.getStoreName() + "\": đây là kho duy nhất "
                        + "đang hoạt động, đơn online lấy hàng từ kho này");
            }
            Usage usage = usageOf(List.of(store)).getOrDefault(storeId, Usage.NONE);
            List<String> reasons = new ArrayList<>();
            if (usage.activeStaff() > 0) {
                reasons.add(usage.activeStaff() + " nhân viên đang làm việc");
            }
            if (usage.openShifts() > 0) {
                reasons.add(usage.openShifts() + " ca bán hàng đang mở");
            }
            if (!reasons.isEmpty()) {
                throw new ConflictException("Không thể tắt \"" + store.getStoreName() + "\": còn " + String.join(" và ", reasons)
                        + ". Hãy chuyển nhân viên sang cửa hàng khác / đóng ca trước");
            }
        }
        store.setIsActive(active);
        storeRepository.saveAndFlush(store);
        return get(storeId);
    }

    // ---------------------------------------------------------------- helpers

    private void ensureNoOtherActiveWarehouse(Integer storeId) {
        storeRepository.findFirstByIsWarehouseTrueAndIsActiveTrueOrderByStoreIdAsc()
                .filter(existing -> !existing.getStoreId().equals(storeId))
                .ifPresent(existing -> {
                    throw new ConflictException("Đã có kho tổng đang hoạt động: " + existing.getStoreName() + " ("
                            + existing.getStoreCode() + "). Hệ thống chỉ có một kho tổng");
                });
    }

    private String nextCode(Integer storeId) {
        String code = String.format("CH%03d", storeId);
        int suffix = 2;
        while (storeRepository.findByStoreCode(code).isPresent()) {
            code = String.format("CH%03d-%d", storeId, suffix++);
        }
        return code;
    }

    private Map<Integer, Usage> usageOf(Collection<Store> stores) {
        if (stores.isEmpty()) {
            return Map.of();
        }
        Map<Integer, Usage> usage = new HashMap<>();
        jdbc.query("""
                SELECT s.store_id,
                       (SELECT COUNT(*) FROM staff_profiles sp WHERE sp.store_id = s.store_id AND sp.is_active = 1) AS active_staff,
                       (SELECT COUNT(*) FROM pos_shifts ps WHERE ps.store_id = s.store_id AND ps.closed_at IS NULL) AS open_shifts,
                       (SELECT COUNT(*) FROM store_inventories i WHERE i.store_id = s.store_id AND i.stock_quantity > 0) AS sku_in_stock,
                       (SELECT COALESCE(SUM(i.stock_quantity), 0) FROM store_inventories i WHERE i.store_id = s.store_id) AS units
                FROM stores s WHERE s.store_id IN (:ids)
                """, new MapSqlParameterSource("ids", stores.stream().map(Store::getStoreId).toList()),
                rs -> {
                    usage.put(rs.getInt("store_id"), new Usage(rs.getLong("active_staff"), rs.getLong("open_shifts"),
                            rs.getLong("sku_in_stock"), rs.getLong("units")));
                });
        return usage;
    }

    private static StoreResponse toResponse(Store store, Map<Integer, Usage> usageByStore) {
        Usage usage = usageByStore.getOrDefault(store.getStoreId(), Usage.NONE);
        return new StoreResponse(store.getStoreId(), store.getStoreCode(), store.getStoreName(), store.getPhone(),
                store.getAddress(), Boolean.TRUE.equals(store.getIsWarehouse()), Boolean.TRUE.equals(store.getIsActive()),
                usage.activeStaff(), usage.openShifts(), usage.skuInStock(), usage.units(), store.getCreatedAt(),
                store.getUpdatedAt());
    }

    private static Sort sortOf(String sort) {
        Map<String, String> fields = Map.of("code", "storeCode", "name", "storeName", "createdat", "createdAt");
        if (sort == null || sort.isBlank()) {
            return Sort.by(Sort.Order.desc("isActive"), Sort.Order.desc("isWarehouse"), Sort.Order.asc("storeName"));
        }
        String[] parts = sort.trim().toLowerCase(Locale.ROOT).split(",");
        String field = fields.get(parts[0]);
        if (field == null) {
            throw new BadRequestException("Không sắp xếp được theo " + parts[0]);
        }
        return Sort.by(parts.length > 1 && parts[1].equals("desc") ? Sort.Direction.DESC : Sort.Direction.ASC, field);
    }

    private Store find(Integer storeId) {
        return storeRepository.findById(storeId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy cửa hàng/kho #" + storeId));
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
