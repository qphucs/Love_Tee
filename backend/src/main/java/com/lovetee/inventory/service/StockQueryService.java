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
import com.lovetee.inventory.repository.StockQuery;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.staff.StaffAccessService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Read side of the stock screens: stock of every SKU (with what online orders hold), stock history and the people
 * who changed stock. One shop, one stock: staff and admin read the same data.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class StockQueryService {

    private final StaffAccessService staffAccessService;
    private final StockQuery stockQuery;
    private final StockHistoryQuery historyQuery;
    private final AccountDirectory accountDirectory;
    private final CategoryTree categoryTree;

    /** filter: all | low (1-5) | out (0); sort: code | sku | name | stock with ,asc / ,desc. */
    public StockList list(AuthenticatedUser user, String keyword, String filter, Integer categoryId, String sort, int page,
                          int size) {
        staffAccessService.memberOf(user);
        StockQuery.Criteria criteria = new StockQuery.Criteria(keyword, parseFilter(filter),
                categoryTree.withDescendants(categoryId), sort, false);
        int pageSize = Paging.size(size);
        int pageIndex = Paging.page(page);
        long total = stockQuery.count(criteria);
        List<StockRow> rows = stockQuery.search(criteria, pageIndex * pageSize, pageSize);
        return new StockList(PageResponse.of(rows, pageIndex, pageSize, total), stockQuery.counts());
    }

    /** One SKU (stock 0 when it was never stocked), e.g. the line of a new stock document. */
    public StockRow row(AuthenticatedUser user, Integer variantId) {
        staffAccessService.memberOf(user);
        return stockQuery.findOne(variantId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy sản phẩm #" + variantId));
    }

    /** Stock history, newest first. type adjust_down = stocktakes that lowered the stock. */
    public PageResponse<MovementRow> movements(AuthenticatedUser user, Integer variantId, Long productId,
                                               String keyword, String type, LocalDate fromDate, LocalDate toDate,
                                               Integer actorId, int page, int size) {
        if (type != null && !type.isBlank() && !StockHistoryQuery.ADJUST_DOWN.equals(type.trim())
                && StockMovementType.fromCode(type.trim()).isEmpty()) {
            throw new BadRequestException("Loại biến động xuất nhập không hợp lệ: " + type);
        }
        if (fromDate != null && toDate != null && toDate.isBefore(fromDate)) {
            throw new BadRequestException("Ngày kết thúc phải sau ngày bắt đầu");
        }
        staffAccessService.memberOf(user);
        MovementCriteria criteria = new MovementCriteria(variantId, productId, keyword, type == null ? null : type.trim(),
                fromDate, toDate, actorId);
        int pageSize = Paging.size(size);
        int pageIndex = Paging.page(page);
        List<MovementRow> rows = historyQuery.searchMovements(criteria, pageIndex * pageSize, pageSize);
        Map<Integer, String> names = accountDirectory.displayNames(rows.stream().map(MovementRow::createdByAccountId).toList());
        return PageResponse.of(rows.stream().map(row -> row.withCreatedByName(names.get(row.createdByAccountId()))).toList(),
                pageIndex, pageSize, historyQuery.countMovements(criteria));
    }

    /** People who changed the stock, for the history filter. */
    public List<Actor> actors(AuthenticatedUser user) {
        staffAccessService.memberOf(user);
        List<Integer> ids = historyQuery.actorIds();
        Map<Integer, String> names = accountDirectory.displayNames(ids);
        return ids.stream()
                .map(id -> new Actor(id, names.getOrDefault(id, "Tài khoản #" + id)))
                .sorted(Comparator.comparing(Actor::name))
                .toList();
    }

    private static StockQuery.Filter parseFilter(String filter) {
        if (filter == null || filter.isBlank() || "all".equalsIgnoreCase(filter)) {
            return StockQuery.Filter.ALL;
        }
        return switch (filter.trim().toLowerCase(Locale.ROOT)) {
            case "low" -> StockQuery.Filter.LOW;
            case "out" -> StockQuery.Filter.OUT;
            default -> throw new BadRequestException("Bộ lọc số tồn không hợp lệ: " + filter);
        };
    }
}
