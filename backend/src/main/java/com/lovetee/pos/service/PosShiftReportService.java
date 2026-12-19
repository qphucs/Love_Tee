package com.lovetee.pos.service;

import com.lovetee.pos.dto.PosShiftDtos.ReportLine;
import com.lovetee.pos.dto.PosShiftDtos.ShiftInvoice;
import com.lovetee.pos.dto.PosShiftDtos.ShiftReport;
import com.lovetee.pos.dto.PosShiftDtos.ShiftView;
import com.lovetee.security.AuthenticatedUser;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;

/**
 * "Báo cáo chốt ca": the shift totals plus what a manager checks when reconciling — discounts split by kind, average
 * invoice, payments with their number of invoices, revenue by category and by product, vouchers used, cash put in and
 * taken out. Counts invoices of the shift still in effect (not cancelled or refunded); goods given back for returns are
 * in the shift totals (totalSales, cashRefunds), the product lines show what was sold.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class PosShiftReportService {

    /** Invoices of the shift still in effect. */
    private static final String SHIFT_INVOICES = "i.shift_id = :shiftId AND i.invoice_status NOT IN ('cancelled', 'refunded')";

    private final PosShiftService shiftService;
    private final NamedParameterJdbcTemplate jdbc;

    public ShiftReport report(AuthenticatedUser user, Integer shiftId) {
        ShiftView shift = shiftService.shift(user, shiftId); // checks who may see it
        MapSqlParameterSource params = new MapSqlParameterSource("shiftId", shiftId);

        BigDecimal[] sales = jdbc.queryForObject("""
                SELECT COUNT(*), COALESCE(SUM(i.grand_total), 0), COALESCE(SUM(i.discount_amount), 0)
                FROM invoices i WHERE""" + " " + SHIFT_INVOICES, params,
                (rs, row) -> new BigDecimal[]{BigDecimal.valueOf(rs.getLong(1)), rs.getBigDecimal(2), rs.getBigDecimal(3)});
        long invoices = sales[0].longValue();
        BigDecimal average = invoices == 0 ? BigDecimal.ZERO : sales[1].divide(sales[0], 0, RoundingMode.HALF_UP);

        // the sale price of a product (chương trình giảm giá) against its list price, over every unit sold
        BigDecimal saleDiscount = jdbc.queryForObject("""
                SELECT COALESCE(SUM((d.original_unit_price - d.unit_price) * d.quantity), 0)
                FROM invoice_details d JOIN invoices i ON i.invoice_id = d.invoice_id
                WHERE d.original_unit_price IS NOT NULL AND d.original_unit_price > d.unit_price AND""" + " " + SHIFT_INVOICES,
                params, BigDecimal.class);

        List<ReportLine> payments = jdbc.query("""
                SELECT t.payment_method, COUNT(DISTINCT t.invoice_id), COALESCE(SUM(t.amount), 0)
                FROM payment_transactions t JOIN invoices i ON i.invoice_id = t.invoice_id
                WHERE t.status = 'success' AND t.payment_method <> 'exchange' AND""" + " " + SHIFT_INVOICES + """

                GROUP BY t.payment_method ORDER BY 3 DESC""", params, this::line);

        List<ReportLine> categories = jdbc.query("""
                SELECT COALESCE(c.category_name, N'Khác'), COALESCE(SUM(d.quantity), 0), COALESCE(SUM(d.line_total), 0)
                FROM invoice_details d
                JOIN invoices i ON i.invoice_id = d.invoice_id
                LEFT JOIN product_variants v ON v.variant_id = d.variant_id
                LEFT JOIN products p ON p.product_id = v.product_id
                LEFT JOIN categories c ON c.category_id = p.category_id
                WHERE""" + " " + SHIFT_INVOICES + """

                GROUP BY COALESCE(c.category_name, N'Khác') ORDER BY 3 DESC, 1""", params, this::line);

        List<ReportLine> products = jdbc.query("""
                SELECT TOP 50 d.product_name_snapshot, COALESCE(SUM(d.quantity), 0), COALESCE(SUM(d.line_total), 0)
                FROM invoice_details d JOIN invoices i ON i.invoice_id = d.invoice_id
                WHERE""" + " " + SHIFT_INVOICES + """

                GROUP BY d.product_name_snapshot ORDER BY 3 DESC, 2 DESC, 1""", params, this::line);

        List<ReportLine> vouchers = jdbc.query("""
                SELECT COALESCE(v.code, cv_v.code, N'Voucher'), COUNT(DISTINCT iv.invoice_id), COALESCE(SUM(iv.discount_amount), 0)
                FROM invoice_vouchers iv
                JOIN invoices i ON i.invoice_id = iv.invoice_id
                LEFT JOIN vouchers v ON v.voucher_id = iv.voucher_id
                LEFT JOIN customer_vouchers cv ON cv.customer_voucher_id = iv.customer_voucher_id
                LEFT JOIN vouchers cv_v ON cv_v.voucher_id = cv.voucher_id
                WHERE""" + " " + SHIFT_INVOICES + """

                GROUP BY COALESCE(v.code, cv_v.code, N'Voucher') ORDER BY 3 DESC""", params, this::line);

        // every invoice of the shift (cancelled / refunded ones too, with their status), newest first
        List<ShiftInvoice> invoiceList = jdbc.query("""
                SELECT TOP 200 i.invoice_id, i.invoice_code, i.created_at, COALESCE(NULLIF(i.receiver_name, N''), c.full_name),
                       i.grand_total, i.invoice_status, i.payment_status
                FROM invoices i LEFT JOIN customer_profiles c ON c.customer_id = i.customer_id
                WHERE i.shift_id = :shiftId
                ORDER BY i.created_at DESC, i.invoice_id DESC""", params,
                (rs, row) -> new ShiftInvoice(rs.getLong(1), rs.getString(2), rs.getTimestamp(3).toLocalDateTime(),
                        rs.getString(4), rs.getBigDecimal(5), rs.getString(6), rs.getString(7)));

        return new ShiftReport(shift, invoices, sales[1], average, saleDiscount, sales[2], payments, categories, products, vouchers,
                shiftService.cashMovements(user, shiftId), invoiceList);
    }

    private ReportLine line(java.sql.ResultSet rs, int row) throws java.sql.SQLException {
        return new ReportLine(rs.getString(1), rs.getLong(2), rs.getBigDecimal(3));
    }
}
