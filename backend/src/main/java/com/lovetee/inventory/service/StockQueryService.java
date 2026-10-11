package com.lovetee.inventory.service;

import com.lovetee.account.service.AccountDirectory;
import com.lovetee.category.CategoryTree;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.Paging;
import com.lovetee.inventory.dto.StockDtos.*;
import com.lovetee.inventory.entity.StockMovementType;
import com.lovetee.inventory.repository.StockHistoryQuery;
import com.lovetee.inventory.repository.StockHistoryQuery.MovementCriteria;
import com.lovetee.inventory.repository.StoreStockQuery;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.staff.StoreAccessService;
import com.lovetee.store.Store;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Read side of the stock screens: stock of a store, stock history and the people who changed stock.
 * Staff always read their own store (another store answers 403); the admin reads any store, or all of them.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class StockQueryService {

    private final StoreAccessService storeAccessService;
    private final StoreStockQuery stockQuery;
    private final StockHistoryQuery historyQuery;
    private final AccountDirectory accountDirectory;
    private final CategoryTree categoryTree;

    /** filter: all | low (1-5) | out (0); sort: code | sku | name | stock with ,asc / ,desc. */
    public StockList list(AuthenticatedUser user, Integer storeId, String keyword, String filter, Integer categoryId,
                          String sort, int page, int size) {
        Store store = storeAccessService.storeFor(user, storeId);
        StoreStockQuery.Criteria criteria = new StoreStockQuery.Criteria(keyword, parseFilter(filter),
                categoryTree.withDescendants(categoryId), sort, false);
        int pageSize = Paging.size(size);
        int pageIndex = Paging.page(page);
        long total = stockQuery.count(store.getStoreId(), criteria);
        List<StockRow> rows = stockQuery.search(store.getStoreId(), criteria, pageIndex * pageSize, pageSize);
        return new StockList(store.getStoreId(), store.getStoreCode(), store.getStoreName(),
                PageResponse.of(rows, pageIndex, pageSize, total), stockQuery.counts(store.getStoreId()));
    }

    /** One SKU of a store (stock 0 when the store never had it), e.g. the line of a new stock document. */
    public StockRow row(AuthenticatedUser user, Integer storeId, Integer variantId) {
        Store store = storeAccessService.storeFor(user, storeId);
        return stockQuery.findOne(store.getStoreId(), variantId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy sản phẩm #" + variantId));
    }

    /** Stock history, newest first. Admin without storeId: every store. type adjust_down = stocktakes that lowered the stock. */
    public PageResponse<MovementRow> movements(AuthenticatedUser user, Integer storeId, Integer variantId, Long productId,
                                               String keyword, String type, LocalDate fromDate, LocalDate toDate,
                                               Integer actorId, int page, int size) {
        if (type != null && !type.isBlank() && !StockHistoryQuery.ADJUST_DOWN.equals(type.trim())
                && StockMovementType.fromCode(type.trim()).isEmpty()) {
            throw new BadRequestException("Loại biến động kho không hợp lệ: " + type);
        }
        if (fromDate != null && toDate != null && toDate.isBefore(fromDate)) {
            throw new BadRequestException("Ngày kết thúc phải sau ngày bắt đầu");
        }
        MovementCriteria criteria = new MovementCriteria(storeAccessService.storeFilterFor(user, storeId), variantId,
                productId, keyword, type == null ? null : type.trim(), fromDate, toDate, actorId);
        int pageSize = Paging.size(size);
        int pageIndex = Paging.page(page);
        List<MovementRow> rows = historyQuery.searchMovements(criteria, pageIndex * pageSize, pageSize);
        Map<Integer, String> names = accountDirectory.displayNames(rows.stream().map(MovementRow::createdByAccountId).toList());
        return PageResponse.of(rows.stream().map(row -> row.withCreatedByName(names.get(row.createdByAccountId()))).toList(),
                pageIndex, pageSize, historyQuery.countMovements(criteria));
    }

    /** People who changed the stock of the store (or of every store for the admin), for the history filter. */
    public List<Actor> actors(AuthenticatedUser user, Integer storeId) {
        List<Integer> ids = historyQuery.actorIds(storeAccessService.storeFilterFor(user, storeId));
        Map<Integer, String> names = accountDirectory.displayNames(ids);
        return ids.stream()
                .map(id -> new Actor(id, names.getOrDefault(id, "Tài khoản #" + id)))
                .sorted(Comparator.comparing(Actor::name))
                .toList();
    }

    private static StoreStockQuery.Filter parseFilter(String filter) {
        if (filter == null || filter.isBlank() || "all".equalsIgnoreCase(filter)) {
            return StoreStockQuery.Filter.ALL;
        }
        return switch (filter.trim().toLowerCase(Locale.ROOT)) {
            case "low" -> StoreStockQuery.Filter.LOW;
            case "out" -> StoreStockQuery.Filter.OUT;
            default -> throw new BadRequestException("Bộ lọc tồn kho không hợp lệ: " + filter);
        };
    }
}
