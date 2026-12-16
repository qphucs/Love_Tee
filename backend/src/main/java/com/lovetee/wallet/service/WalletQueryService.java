package com.lovetee.wallet.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.search.DateRanges;
import com.lovetee.common.search.KeywordSearch;
import com.lovetee.common.util.Paging;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.shop.StoreSettingsService;
import com.lovetee.wallet.config.PaymentProperties;
import com.lovetee.wallet.dto.WalletDtos.*;
import com.lovetee.wallet.entity.PaymentWebhookEvent;
import com.lovetee.wallet.entity.WalletTopup;
import com.lovetee.wallet.entity.WalletTransaction;
import com.lovetee.wallet.entity.WalletTransactionType;
import com.lovetee.wallet.entity.WalletWithdrawal;
import com.lovetee.wallet.repository.PaymentWebhookEventRepository;
import com.lovetee.wallet.repository.WalletTopupRepository;
import com.lovetee.wallet.repository.WalletTransactionRepository;
import com.lovetee.wallet.repository.WalletWithdrawalRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Read side of Ví LoveTee: balance and totals, the ledger with the code of what each line refers to, the customer's
 * spending statistics (SQL aggregates) and the admin lists. Never changes money.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class WalletQueryService {

    private static final List<String> OPEN_WITHDRAWALS = List.of(WalletWithdrawal.PENDING, WalletWithdrawal.APPROVED);

    /**
     * Invoices that count as spending: paid in full, not cancelled nor refunded (a refund gives the whole invoice
     * back). Top-ups and withdrawals are wallet movements, never spending.
     */
    private static final String SPENT = """
            FROM invoices i
            WHERE i.customer_id = :customerId AND i.payment_status = 'paid'
              AND i.invoice_status NOT IN ('cancelled', 'refunded')
              AND i.created_at >= :from AND i.created_at < :to
            """;

    private final WalletService walletService;
    private final WalletTransactionRepository transactionRepository;
    private final WalletTopupRepository topupRepository;
    private final WalletWithdrawalRepository withdrawalRepository;
    private final PaymentWebhookEventRepository eventRepository;
    private final BankAccountService bankAccountService;
    private final CustomerProfileRepository customerProfileRepository;
    private final StoreSettingsService storeSettingsService;
    private final PaymentProperties properties;
    private final NamedParameterJdbcTemplate jdbc;
    private final com.lovetee.account.service.AccountDirectory accountDirectory;
    private final Clock clock;

    public WalletOverview overview(Long customerId) {
        Limits limits = new Limits(WalletRules.TOPUP_MIN, WalletRules.TOPUP_MAX, WalletRules.STEP,
                WalletRules.MAX_PENDING_TOPUPS, WalletRules.WITHDRAW_MIN, WalletRules.WITHDRAW_DAILY_COUNT,
                WalletRules.WITHDRAW_DAILY_AMOUNT, WalletRules.WITHDRAW_FEE, WalletRules.MAX_BANK_ACCOUNTS,
                storeSettingsService.receivingAccount().isPresent());
        return new WalletOverview(
                walletService.balance(customerId),
                transactionRepository.sumByTypes(customerId, List.of(WalletTransactionType.TOPUP.getCode())),
                withdrawalRepository.sumByStatuses(customerId, List.of(WalletWithdrawal.COMPLETED)),
                withdrawalRepository.countByCustomerIdAndStatusIn(customerId, OPEN_WITHDRAWALS),
                withdrawalRepository.sumByStatuses(customerId, OPEN_WITHDRAWALS),
                topupRepository.countByCustomerIdAndStatusAndExpiresAtAfter(customerId, WalletTopup.PENDING, LocalDateTime.now(clock)),
                properties.provider(), properties.isDemo(), limits);
    }

    /** type: a WalletTransactionType code or empty; from / to: days, both included. */
    public PageResponse<TransactionView> transactions(Long customerId, String type, LocalDate from, LocalDate to,
                                                      int page, int size) {
        String typeCode = type == null || type.isBlank() ? null : WalletTransactionType.fromCode(type)
                .orElseThrow(() -> new BadRequestException("Loại giao dịch không hợp lệ: " + type)).getCode();
        checkRange(from, to);
        Page<WalletTransaction> rows = transactionRepository.search(customerId, typeCode,
                from == null ? null : from.atStartOfDay(), to == null ? null : to.plusDays(1).atStartOfDay(),
                Paging.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt", "walletTransactionId")));
        Map<String, Map<Integer, String>> codes = referenceCodes(rows.getContent());
        return PageResponse.from(rows, row -> transactionView(row, codes));
    }

    /**
     * Spending of [from, to] (days, both included; empty = everything): count, total, average, voucher savings and
     * payment method shares; the 12 months ending with the month of `to` (or this month) for the chart.
     */
    public SpendingView spending(Long customerId, LocalDate from, LocalDate to) {
        checkRange(from, to);
        LocalDateTime start = from == null ? LocalDate.of(2000, 1, 1).atStartOfDay() : from.atStartOfDay();
        LocalDateTime end = to == null ? LocalDate.now(clock).plusDays(1).atStartOfDay() : to.plusDays(1).atStartOfDay();
        MapSqlParameterSource params = new MapSqlParameterSource("customerId", customerId)
                .addValue("from", start).addValue("to", end);

        Map<String, Object> totals = jdbc.queryForMap("""
                SELECT COUNT(*) AS orders, COALESCE(SUM(i.grand_total), 0) AS total,
                       COALESCE(SUM(i.discount_amount), 0) AS savings
                """ + SPENT, params);
        long orders = ((Number) totals.get("orders")).longValue();
        BigDecimal total = (BigDecimal) totals.get("total");
        BigDecimal average = orders == 0 ? BigDecimal.ZERO : total.divide(BigDecimal.valueOf(orders), 0, RoundingMode.HALF_UP);

        List<MethodShare> methods = new ArrayList<>();
        List<Map<String, Object>> methodRows = jdbc.queryForList("""
                SELECT pt.payment_method AS method, SUM(pt.amount) AS amount
                FROM payment_transactions pt
                WHERE pt.status = 'success' AND pt.invoice_id IN (SELECT i.invoice_id
                """ + SPENT + ") GROUP BY pt.payment_method ORDER BY SUM(pt.amount) DESC", params);
        BigDecimal methodTotal = methodRows.stream().map(row -> (BigDecimal) row.get("amount")).reduce(BigDecimal.ZERO, BigDecimal::add);
        for (Map<String, Object> row : methodRows) {
            BigDecimal amount = (BigDecimal) row.get("amount");
            double percent = methodTotal.signum() == 0 ? 0 : amount.multiply(BigDecimal.valueOf(100))
                    .divide(methodTotal, 1, RoundingMode.HALF_UP).doubleValue();
            String method = (String) row.get("method");
            methods.add(new MethodShare(method, WalletLabels.method(method), amount, percent));
        }

        YearMonth last = YearMonth.from(to == null ? LocalDate.now(clock) : to);
        YearMonth first = last.minusMonths(11);
        MapSqlParameterSource monthParams = new MapSqlParameterSource("customerId", customerId)
                .addValue("from", first.atDay(1).atStartOfDay()).addValue("to", last.plusMonths(1).atDay(1).atStartOfDay());
        Map<YearMonth, MonthPoint> byMonth = new HashMap<>();
        jdbc.query("""
                SELECT YEAR(i.created_at) AS y, MONTH(i.created_at) AS m, SUM(i.grand_total) AS amount, COUNT(*) AS orders
                """ + SPENT + " GROUP BY YEAR(i.created_at), MONTH(i.created_at)", monthParams, rs -> {
            YearMonth month = YearMonth.of(rs.getInt("y"), rs.getInt("m"));
            byMonth.put(month, new MonthPoint(month.toString(), rs.getBigDecimal("amount"), rs.getLong("orders")));
        });
        List<MonthPoint> months = new ArrayList<>();
        for (YearMonth month = first; !month.isAfter(last); month = month.plusMonths(1)) {
            months.add(byMonth.getOrDefault(month, new MonthPoint(month.toString(), BigDecimal.ZERO, 0)));
        }
        return new SpendingView(from, to, orders, total, average, (BigDecimal) totals.get("savings"), months, methods);
    }

    // ---------------------------------------------------------------- admin

    /** Wallet block of the customer drawer: balance, totals, last 10 lines and linked accounts (full numbers). */
    public CustomerWalletView customerWallet(Long customerId) {
        Page<WalletTransaction> recent = transactionRepository.search(customerId, null, null, null,
                Paging.of(0, 10, Sort.by(Sort.Direction.DESC, "createdAt", "walletTransactionId")));
        Map<String, Map<Integer, String>> codes = referenceCodes(recent.getContent());
        return new CustomerWalletView(customerId, walletService.balance(customerId),
                transactionRepository.sumByTypes(customerId, List.of(WalletTransactionType.TOPUP.getCode())),
                withdrawalRepository.sumByStatuses(customerId, List.of(WalletWithdrawal.COMPLETED)),
                withdrawalRepository.countByCustomerIdAndStatusIn(customerId, OPEN_WITHDRAWALS),
                recent.getContent().stream().map(row -> transactionView(row, codes)).toList(),
                bankAccountService.listForAdmin(customerId));
    }

    /** status: pending | completed | expired | cancelled | mismatch; late = only payments that came after the deadline. */
    public PageResponse<AdminTopupView> topups(String status, Boolean late, String keyword, Long customerId,
                                                LocalDate fromDate, LocalDate toDate, int page, int size) {
        DateRanges.requireOrdered(fromDate, toDate);
        String code = keyword == null || keyword.isBlank() ? null : "%" + keyword.trim().toUpperCase(Locale.ROOT) + "%";
        Page<WalletTopup> rows = topupRepository.search(status == null || status.isBlank() ? null : status, late, code,
                customerId, DateRanges.startOf(fromDate), DateRanges.endExclusiveOf(toDate),
                Paging.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt", "topupId")));
        Map<Long, CustomerProfile> customers = customerProfileRepository.findAllById(
                        rows.getContent().stream().map(WalletTopup::getCustomerId).distinct().toList()).stream()
                .collect(Collectors.toMap(CustomerProfile::getCustomerId, Function.identity()));
        return PageResponse.from(rows, topup -> {
            CustomerProfile customer = customers.get(topup.getCustomerId());
            return new AdminTopupView(topup.getTopupId(), topup.getTopupCode(), topup.getCustomerId(),
                    customer == null ? null : customer.getCustomerCode(), customer == null ? null : customer.getFullName(),
                    topup.getAmount(), topup.getStatus(), WalletLabels.topup(topup.getStatus()), topup.getProvider(),
                    topup.getProviderTransactionId(), topup.getReceivedAmount(), Boolean.TRUE.equals(topup.getLatePayment()),
                    topup.getAdminNote(), topup.getExpiresAt(), topup.getCompletedAt(), topup.getCreatedAt());
        });
    }

    /** Counters of the admin dashboard card and of the "Ví & giao dịch" page (one SQL query). */
    public AdminWalletSummary adminSummary() {
        Map<String, Object> row = jdbc.queryForMap("""
                SELECT
                  (SELECT COUNT(*) FROM wallet_withdrawals WHERE status = 'pending') AS pending_w,
                  (SELECT COUNT(*) FROM wallet_withdrawals WHERE status = 'approved') AS approved_w,
                  (SELECT COALESCE(SUM(amount), 0) FROM wallet_withdrawals WHERE status IN ('pending', 'approved')) AS waiting_amount,
                  (SELECT COUNT(*) FROM wallet_topups WHERE status = 'mismatch') AS mismatch_t,
                  (SELECT COUNT(*) FROM wallet_topups WHERE late_payment = 1 AND completed_at >= :since) AS late_t,
                  (SELECT COUNT(*) FROM payment_webhook_events WHERE result = 'unmatched' AND received_at >= :since) AS unmatched_e,
                  (SELECT COALESCE(SUM(wallet_balance), 0) FROM customer_profiles) AS balances,
                  (SELECT COUNT(*) FROM invoice_refunds WHERE status = 'pending') AS pending_r,
                  (SELECT COALESCE(SUM(amount), 0) FROM invoice_refunds WHERE status = 'pending') AS pending_r_amount
                """, new MapSqlParameterSource("since", LocalDateTime.now(clock).minusDays(30)));
        return new AdminWalletSummary(((Number) row.get("pending_w")).longValue(), ((Number) row.get("approved_w")).longValue(),
                (BigDecimal) row.get("waiting_amount"), ((Number) row.get("mismatch_t")).longValue(),
                ((Number) row.get("late_t")).longValue(), ((Number) row.get("unmatched_e")).longValue(),
                (BigDecimal) row.get("balances"), eventRepository.countOpen(), ((Number) row.get("pending_r")).longValue(),
                (BigDecimal) row.get("pending_r_amount"));
    }

    /**
     * result: matched | mismatch | late | unmatched, empty = every transfer; open = only the transfers still waiting for
     * the admin (money no order took). Newest first, with the customer the transfer most likely belongs to.
     */
    public PageResponse<AdminTransferView> transfers(String result, boolean open, String keyword, LocalDate fromDate,
                                                      LocalDate toDate, int page, int size) {
        DateRanges.requireOrdered(fromDate, toDate);
        Page<PaymentWebhookEvent> rows = eventRepository.search(result == null || result.isBlank() ? null : result, open,
                KeywordSearch.pattern(keyword),
                DateRanges.startOf(fromDate), DateRanges.endExclusiveOf(toDate),
                Paging.of(page, size, Sort.by(Sort.Direction.DESC, "receivedAt", "eventId")));
        Map<Integer, TransferLinks> links = transferLinks(rows.getContent());
        Map<Integer, String> names = accountDirectory.displayNames(rows.getContent().stream()
                .map(PaymentWebhookEvent::getResolvedByAccountId).filter(Objects::nonNull).distinct().toList());
        return PageResponse.from(rows, event -> transferView(event, links.getOrDefault(event.getEventId(), TransferLinks.NONE),
                event.getResolvedByAccountId() == null ? null : names.get(event.getResolvedByAccountId())));
    }

    /** One transfer, as the list shows it (after the admin settled it). */
    public AdminTransferView transfer(Integer eventId) {
        PaymentWebhookEvent event = eventRepository.findById(eventId)
                .orElseThrow(() -> new com.lovetee.common.exception.ResourceNotFoundException("Không tìm thấy giao dịch #" + eventId));
        Map<Integer, String> names = event.getResolvedByAccountId() == null ? Map.of()
                : accountDirectory.displayNames(List.of(event.getResolvedByAccountId()));
        return transferView(event, transferLinks(List.of(event)).getOrDefault(eventId, TransferLinks.NONE),
                event.getResolvedByAccountId() == null ? null : names.get(event.getResolvedByAccountId()));
    }

    /** Codes of the top-up / invoice a transfer named, its likely customer, and the customer it was settled for. */
    private record TransferLinks(String topupCode, String invoiceCode, Long customerId, String customerCode,
                                 String customerName, boolean customerHasWallet, String resolvedCustomerCode,
                                 String resolvedCustomerName) {
        static final TransferLinks NONE = new TransferLinks(null, null, null, null, null, false, null, null);
    }

    private Map<Integer, TransferLinks> transferLinks(List<PaymentWebhookEvent> events) {
        if (events.isEmpty()) {
            return Map.of();
        }
        Map<Integer, TransferLinks> links = new HashMap<>();
        jdbc.query("""
                SELECT e.event_id, t.topup_code, i.invoice_code, c.customer_id, c.customer_code, c.full_name, c.account_id,
                       rc.customer_code AS r_code, rc.full_name AS r_name
                FROM payment_webhook_events e
                LEFT JOIN wallet_topups t ON t.topup_id = e.topup_id
                LEFT JOIN invoices i ON i.invoice_id = e.invoice_id
                LEFT JOIN customer_profiles c ON c.customer_id = COALESCE(i.customer_id, t.customer_id)
                LEFT JOIN customer_profiles rc ON rc.customer_id = e.resolved_customer_id
                WHERE e.event_id IN (:ids)
                """, new MapSqlParameterSource("ids", events.stream().map(PaymentWebhookEvent::getEventId).toList()), rs -> {
            long customerId = rs.getLong("customer_id");
            boolean known = !rs.wasNull();
            links.put(rs.getInt("event_id"), new TransferLinks(rs.getString("topup_code"), rs.getString("invoice_code"),
                    known ? customerId : null, rs.getString("customer_code"), rs.getString("full_name"),
                    known && rs.getObject("account_id") != null, rs.getString("r_code"), rs.getString("r_name")));
        });
        return links;
    }

    private static AdminTransferView transferView(PaymentWebhookEvent event, TransferLinks links, String resolvedBy) {
        return new AdminTransferView(event.getEventId(), event.getProvider(), event.getProviderTransactionId(),
                event.getAmount(), event.getContent(), event.getReceivingAccount(), event.getTransactionTime(),
                event.getResult(), event.getTopupId(), links.topupCode(), event.getReceivedAt(),
                event.getInvoiceId(), links.invoiceCode(),
                event.needsResolution() && event.getResolution() == null,
                links.customerId(), links.customerCode(), links.customerName(), links.customerHasWallet(),
                event.getResolution(), WalletLabels.transferResolution(event.getResolution()),
                links.resolvedCustomerCode(), links.resolvedCustomerName(), event.getResolutionReference(),
                event.getResolutionNote(), resolvedBy, event.getResolvedAt());
    }

    // ---------------------------------------------------------------- helpers

    private static TransactionView transactionView(WalletTransaction row, Map<String, Map<Integer, String>> codes) {
        String code = row.getReferenceType() == null || row.getReferenceId() == null ? null
                : codes.getOrDefault(row.getReferenceType(), Map.of()).get(row.getReferenceId());
        return new TransactionView(row.getWalletTransactionId(), row.getType(), WalletLabels.transaction(row.getType()),
                row.getAmount(), row.getBalanceAfter(), row.getReferenceType(), row.getReferenceId(), code, row.getNote(),
                row.getCreatedAt());
    }

    /** Codes of the invoices / top-ups / withdrawals named by a page of the ledger, one query per kind. */
    private Map<String, Map<Integer, String>> referenceCodes(List<WalletTransaction> rows) {
        Map<String, Map<Integer, String>> codes = new HashMap<>();
        lookup(codes, rows, "invoice", "SELECT invoice_id AS id, invoice_code AS code FROM invoices WHERE invoice_id IN (:ids)");
        lookup(codes, rows, "topup", "SELECT topup_id AS id, topup_code AS code FROM wallet_topups WHERE topup_id IN (:ids)");
        lookup(codes, rows, "withdrawal",
                "SELECT withdrawal_id AS id, withdrawal_code AS code FROM wallet_withdrawals WHERE withdrawal_id IN (:ids)");
        return codes;
    }

    private void lookup(Map<String, Map<Integer, String>> codes, List<WalletTransaction> rows, String type, String sql) {
        Set<Integer> ids = rows.stream().filter(row -> type.equals(row.getReferenceType()) && row.getReferenceId() != null)
                .map(WalletTransaction::getReferenceId).collect(Collectors.toSet());
        if (ids.isEmpty()) {
            return;
        }
        Map<Integer, String> found = new HashMap<>();
        jdbc.query(sql, new MapSqlParameterSource("ids", ids), rs -> {
            found.put(rs.getInt("id"), rs.getString("code"));
        });
        codes.put(type, found);
    }

    private static void checkRange(LocalDate from, LocalDate to) {
        if (from != null && to != null && from.isAfter(to)) {
            throw new BadRequestException("Ngày bắt đầu phải trước ngày kết thúc");
        }
    }
}
