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
import com.lovetee.inventory.repository.StockReportQuery;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.staff.StaffAccessService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Read side of the stock screens: stock of every SKU (with what online orders hold), stock history, the people
 * who changed stock and the "Xuất nhập tồn" report. One shop, one stock: staff and admin read the same data.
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
    private final StockReportQuery reportQuery;
    private final Clock clock;

    /** The report can be downloaded up to this many SKUs (more: narrow the filters). */
    static final int MAX_EXPORT_ROWS = 5000;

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

    /**
     * "Xuất nhập tồn" of a period (whole days, both included; default: this month until today): opening stock, in, out
     * and closing stock of every SKU that matters in the period, with the totals of the whole filtered report.
     * includeEmpty = also the SKUs with no stock and no movement.
     */
    public StockReport report(AuthenticatedUser user, LocalDate fromDate, LocalDate toDate, String keyword,
                              Integer categoryId, boolean includeEmpty, int page, int size) {
        staffAccessService.memberOf(user);
        StockReportQuery.Criteria criteria = reportCriteria(fromDate, toDate, keyword, categoryId, includeEmpty);
        int pageSize = Paging.size(size);
        int pageIndex = Paging.page(page);
        List<ReportRow> rows = reportQuery.search(criteria, pageIndex * pageSize, pageSize);
        ReportTotals totals = reportQuery.totals(criteria);
        return new StockReport(criteria.fromDate(), criteria.toDate(),
                PageResponse.of(rows, pageIndex, pageSize, totals.skuCount()), totals);
    }

    /** The same report as a CSV file for Excel (semicolon separated, UTF-8 with BOM), at most MAX_EXPORT_ROWS SKUs. */
    public ReportFile reportFile(AuthenticatedUser user, LocalDate fromDate, LocalDate toDate, String keyword,
                                 Integer categoryId, boolean includeEmpty) {
        staffAccessService.memberOf(user);
        StockReportQuery.Criteria criteria = reportCriteria(fromDate, toDate, keyword, categoryId, includeEmpty);
        ReportTotals totals = reportQuery.totals(criteria);
        if (totals.skuCount() > MAX_EXPORT_ROWS) {
            throw new BadRequestException("Báo cáo có " + totals.skuCount() + " dòng, tối đa " + MAX_EXPORT_ROWS
                    + " dòng mỗi lần tải. Hãy lọc theo danh mục hoặc từ khoá.");
        }
        List<ReportRow> rows = reportQuery.search(criteria, 0, MAX_EXPORT_ROWS);
        String name = "xuat-nhap-ton_" + criteria.fromDate() + "_" + criteria.toDate() + ".csv";
        return new ReportFile(name, ReportCsv.of(criteria.fromDate(), criteria.toDate(), rows, totals));
    }

    private StockReportQuery.Criteria reportCriteria(LocalDate fromDate, LocalDate toDate, String keyword,
                                                     Integer categoryId, boolean includeEmpty) {
        LocalDate today = LocalDate.now(clock);
        LocalDate to = toDate != null ? toDate : today;
        LocalDate from = fromDate != null ? fromDate : to.withDayOfMonth(1);
        if (to.isBefore(from)) {
            throw new BadRequestException("Ngày kết thúc phải sau ngày bắt đầu");
        }
        return new StockReportQuery.Criteria(from, to, keyword, categoryTree.withDescendants(categoryId), includeEmpty);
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
