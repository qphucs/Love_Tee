package com.lovetee.checkout.service;

import com.lovetee.cart.dto.AddPairToCartRequest;
import com.lovetee.cart.dto.AddToCartRequest;
import com.lovetee.cart.service.CartService;
import com.lovetee.checkout.dto.MyOrderDtos.*;
import com.lovetee.checkout.entity.InvoiceStatus;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.search.DateRanges;
import com.lovetee.common.search.KeywordSearch;
import com.lovetee.common.util.Paging;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.util.*;

/**
 * "Đơn mua" of the signed-in customer: tabs with their counts, keyword search on the server (order code, product
 * name, SKU; without case and marks), order cards with the first lines and their pictures, and "Mua lại".
 * Plain SQL: one query for the counts, one for the page, one for the lines and one for the payments of the page.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class MyOrderService {

    public static final List<String> TABS = List.of("all", "pending", "processing", "shipping", "completed", "cancelled");
    private static final int LINES_ON_CARD = 3;

    private static final Map<String, String> TAB_FILTER = Map.of(
            "pending", "i.invoice_status = 'pending'",
            "processing", "i.invoice_status IN ('confirmed', 'processing')",
            "shipping", "i.invoice_status = 'shipping'",
            "completed", "i.invoice_status = 'completed'",
            "cancelled", "i.invoice_status IN ('cancelled', 'refunded')");

    private final NamedParameterJdbcTemplate jdbc;
    private final CartService cartService;

    public MyOrdersView search(Long customerId, String tab, String keyword, LocalDate fromDate, LocalDate toDate,
                                 int page, int size) {
        String wanted = tab == null || tab.isBlank() ? "all" : tab.trim().toLowerCase(Locale.ROOT);
        if (!TABS.contains(wanted)) {
            throw new BadRequestException("Tab không hợp lệ: " + tab + " (chọn " + String.join(", ", TABS) + ")");
        }
        String pattern = KeywordSearch.pattern(keyword);
        MapSqlParameterSource params = new MapSqlParameterSource("customerId", customerId).addValue("kw", pattern);
        String where = "i.customer_id = :customerId" + (pattern == null ? "" : " AND (" + KeywordSearch.sqlAnyContains("kw", "i.invoice_code")
                + " OR EXISTS (SELECT 1 FROM invoice_details d WHERE d.invoice_id = i.invoice_id AND "
                + KeywordSearch.sqlAnyContains("kw", "d.product_name_snapshot", "d.sku_snapshot") + "))");
        // the day the order was placed; both days included
        DateRanges.requireOrdered(fromDate, toDate);
        if (fromDate != null) {
            where += " AND i.created_at >= :fromTime";
            params.addValue("fromTime", Timestamp.valueOf(fromDate.atStartOfDay()));
        }
        if (toDate != null) {
            where += " AND i.created_at < :toTime";
            params.addValue("toTime", Timestamp.valueOf(toDate.plusDays(1).atStartOfDay()));
        }

        Map<String, Object> c = jdbc.queryForMap("""
                SELECT COUNT(*) AS all_count,
                       SUM(CASE WHEN i.invoice_status = 'pending' THEN 1 ELSE 0 END) AS pending,
                       SUM(CASE WHEN i.invoice_status IN ('confirmed', 'processing') THEN 1 ELSE 0 END) AS processing,
                       SUM(CASE WHEN i.invoice_status = 'shipping' THEN 1 ELSE 0 END) AS shipping,
                       SUM(CASE WHEN i.invoice_status = 'completed' THEN 1 ELSE 0 END) AS completed,
                       SUM(CASE WHEN i.invoice_status IN ('cancelled', 'refunded') THEN 1 ELSE 0 END) AS cancelled
                FROM invoices i WHERE\s""" + where, params);
        TabCounts counts = new TabCounts(number(c.get("all_count")), number(c.get("pending")), number(c.get("processing")),
                number(c.get("shipping")), number(c.get("completed")), number(c.get("cancelled")));
        long total = switch (wanted) {
            case "pending" -> counts.pending();
            case "processing" -> counts.processing();
            case "shipping" -> counts.shipping();
            case "completed" -> counts.completed();
            case "cancelled" -> counts.cancelled();
            default -> counts.all();
        };

        int pageIndex = Paging.page(page);
        int pageSize = Paging.size(size);
        String filtered = where + ("all".equals(wanted) ? "" : " AND " + TAB_FILTER.get(wanted));
        List<Map<String, Object>> rows = total == 0 ? List.of() : jdbc.queryForList("""
                SELECT i.invoice_id, i.invoice_code, i.invoice_channel, i.invoice_status, i.payment_status, i.grand_total,
                       i.created_at
                FROM invoices i WHERE\s""" + filtered + """
                 ORDER BY i.created_at DESC, i.invoice_id DESC
                OFFSET :offset ROWS FETCH NEXT :size ROWS ONLY
                """, params.addValue("offset", pageIndex * pageSize).addValue("size", pageSize));

        List<Long> ids = rows.stream().map(row -> ((Number) row.get("invoice_id")).longValue()).toList();
        Map<Long, List<Map<String, Object>>> lines = linesOf(ids);
        Map<Long, List<Map<String, Object>>> payments = paymentsOf(ids);
        List<OrderCard> cards = rows.stream().map(row -> card(row, lines, payments)).toList();
        return new MyOrdersView(wanted, KeywordSearch.normalize(keyword), counts, PageResponse.of(cards, pageIndex, pageSize, total));
    }

    /**
     * "Mua lại": every shirt of the order goes back into the cart (same quantity, today's price). Custom shirts,
     * products no longer sold and lines without enough stock are skipped with the reason. Each line is added on its
     * own (one failure does not undo the others).
     */
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public ReorderResult reorder(Long customerId, Long invoiceId) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT d.variant_id, d.custom_request_id, d.product_name_snapshot, d.option_snapshot, d.quantity,
                       d.pair_group_id
                FROM invoice_details d JOIN invoices i ON i.invoice_id = d.invoice_id
                WHERE d.invoice_id = :invoiceId AND i.customer_id = :customerId AND d.is_gift = 0
                ORDER BY d.invoice_detail_id
                """, new MapSqlParameterSource("invoiceId", invoiceId).addValue("customerId", customerId));
        if (rows.isEmpty()) {
            throw new ResourceNotFoundException("Không tìm thấy đơn hàng #" + invoiceId);
        }
        int addedLines = 0;
        int addedQuantity = 0;
        List<SkippedLine> skipped = new ArrayList<>();
        Set<String> pairsDone = new HashSet<>();
        for (Map<String, Object> row : rows) {
            String name = (String) row.get("product_name_snapshot")
                    + (row.get("option_snapshot") == null ? "" : " (" + row.get("option_snapshot") + ")");
            int quantity = ((Number) row.get("quantity")).intValue();
            String pairGroup = (String) row.get("pair_group_id");
            if (pairGroup != null) {
                // the two lines of a pair go back to the cart as one pair (at the pair price of today)
                if (!pairsDone.add(pairGroup)) {
                    continue;
                }
                List<Map<String, Object>> pair = rows.stream().filter(other -> pairGroup.equals(other.get("pair_group_id"))).toList();
                if (pair.size() != 2 || pair.stream().anyMatch(other -> other.get("variant_id") == null)) {
                    skipped.add(new SkippedLine(name, "Cặp áo không còn đủ trong hệ thống"));
                    continue;
                }
                try {
                    cartService.addPair(customerId, AddPairToCartRequest.builder()
                            .firstVariantId(((Number) pair.get(0).get("variant_id")).longValue())
                            .secondVariantId(((Number) pair.get(1).get("variant_id")).longValue())
                            .quantity(quantity).build());
                    addedLines += 2;
                    addedQuantity += quantity * 2;
                } catch (RuntimeException e) {
                    skipped.add(new SkippedLine(name, reasonOf(e)));
                }
                continue;
            }
            if (row.get("custom_request_id") != null) {
                skipped.add(new SkippedLine(name, "Áo custom: không đặt lại được, hãy liên hệ shop"));
                continue;
            }
            Long variantId = row.get("variant_id") == null ? null : ((Number) row.get("variant_id")).longValue();
            if (variantId == null) {
                skipped.add(new SkippedLine(name, "Sản phẩm không còn trong hệ thống"));
                continue;
            }
            try {
                cartService.addItem(customerId, AddToCartRequest.builder().variantId(variantId).quantity(quantity).build());
                addedLines++;
                addedQuantity += quantity;
            } catch (RuntimeException e) {
                skipped.add(new SkippedLine(name, reasonOf(e)));
            }
        }
        log.info("Customer {} reordered invoice {}: {} line(s) added, {} skipped", customerId, invoiceId, addedLines, skipped.size());
        return new ReorderResult(addedLines, addedQuantity, skipped);
    }

    // ---------------------------------------------------------------- helpers

    private Map<Long, List<Map<String, Object>>> linesOf(List<Long> ids) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        Map<Long, List<Map<String, Object>>> byInvoice = new HashMap<>();
        jdbc.queryForList("""
                SELECT d.invoice_id, d.product_name_snapshot, d.option_snapshot, d.quantity, d.line_total,
                       d.variant_id, d.custom_request_id,
                       (SELECT TOP 1 pi.image_url FROM product_variants v
                        JOIN product_images pi ON pi.product_id = v.product_id AND pi.is_active = 1
                        LEFT JOIN product_colors pc ON pc.color_id = pi.color_id
                        WHERE v.variant_id = d.variant_id
                        ORDER BY CASE WHEN LTRIM(RTRIM(pc.color_name)) = LTRIM(RTRIM(v.color)) THEN 0
                                      WHEN pi.color_id IS NULL THEN 1 ELSE 2 END,
                                 pi.is_thumbnail DESC, pi.display_order, pi.image_id) AS image_url
                FROM invoice_details d WHERE d.invoice_id IN (:ids) ORDER BY d.invoice_detail_id
                """, new MapSqlParameterSource("ids", ids))
                .forEach(row -> byInvoice.computeIfAbsent(((Number) row.get("invoice_id")).longValue(), id -> new ArrayList<>()).add(row));
        return byInvoice;
    }

    private Map<Long, List<Map<String, Object>>> paymentsOf(List<Long> ids) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        Map<Long, List<Map<String, Object>>> byInvoice = new HashMap<>();
        jdbc.queryForList("""
                SELECT invoice_id, payment_method, amount FROM payment_transactions
                WHERE invoice_id IN (:ids) ORDER BY payment_transaction_id
                """, new MapSqlParameterSource("ids", ids))
                .forEach(row -> byInvoice.computeIfAbsent(((Number) row.get("invoice_id")).longValue(), id -> new ArrayList<>()).add(row));
        return byInvoice;
    }

    private static OrderCard card(Map<String, Object> row, Map<Long, List<Map<String, Object>>> lines,
                                  Map<Long, List<Map<String, Object>>> payments) {
        Long id = ((Number) row.get("invoice_id")).longValue();
        List<Map<String, Object>> mine = lines.getOrDefault(id, List.of());
        List<OrderLine> shown = mine.stream().limit(LINES_ON_CARD).map(line -> new OrderLine(
                (String) line.get("product_name_snapshot"), (String) line.get("option_snapshot"),
                ((Number) line.get("quantity")).intValue(), (BigDecimal) line.get("line_total"),
                (String) line.get("image_url"), line.get("custom_request_id") != null)).toList();
        int items = mine.stream().mapToInt(line -> ((Number) line.get("quantity")).intValue()).sum();
        boolean reorderable = mine.stream().anyMatch(line -> line.get("custom_request_id") == null
                && line.get("variant_id") != null);

        List<Map<String, Object>> paid = payments.getOrDefault(id, List.of());
        String method = paid.stream().map(p -> (String) p.get("payment_method"))
                .filter(m -> !InvoiceWalletPayments.WALLET.equals(m)).findFirst()
                .orElse(paid.isEmpty() ? null : InvoiceWalletPayments.WALLET);
        BigDecimal wallet = paid.stream().filter(p -> InvoiceWalletPayments.WALLET.equals(p.get("payment_method")))
                .map(p -> (BigDecimal) p.get("amount")).reduce(BigDecimal.ZERO, BigDecimal::add);

        String status = (String) row.get("invoice_status");
        InvoiceStatus known = InvoiceStatus.fromCode(status).orElse(null);
        boolean online = !"pos".equals(row.get("invoice_channel"));
        return new OrderCard(id, (String) row.get("invoice_code"), (String) row.get("invoice_channel"), status,
                known == null ? status : known.getLabel(), (String) row.get("payment_status"), method, wallet,
                (BigDecimal) row.get("grand_total"), items, shown, Math.max(0, mine.size() - LINES_ON_CARD),
                toDateTime(row.get("created_at")), online && known != null && InvoiceStatusPolicy.canCustomerCancel(known),
                reorderable);
    }

    private static java.time.LocalDateTime toDateTime(Object value) {
        if (value instanceof java.sql.Timestamp timestamp) {
            return timestamp.toLocalDateTime();
        }
        return value instanceof java.time.LocalDateTime dateTime ? dateTime : null;
    }

    private static long number(Object value) {
        return value == null ? 0 : ((Number) value).longValue();
    }

    /** The message of a cart refusal, in Vietnamese for the few English messages of the cart module. */
    private static String reasonOf(RuntimeException e) {
        String message = e.getMessage() == null ? "" : e.getMessage();
        if (message.startsWith("Product variant not found")) {
            return "Sản phẩm không còn trong hệ thống";
        }
        return message.isBlank() ? "Không thêm được vào giỏ" : message;
    }
}
