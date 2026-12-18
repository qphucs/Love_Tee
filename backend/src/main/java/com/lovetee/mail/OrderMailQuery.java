package com.lovetee.mail;

import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

/** Data of the thank-you card email, read with plain SQL (the mail runs after the order's transaction). */
@Repository
public class OrderMailQuery {

    public record Order(long invoiceId, String invoiceCode, LocalDateTime createdAt, String customerName, String email,
                        String partnerName, String receiverName, String receiverPhone, String receiverAddress,
                        BigDecimal subtotal, BigDecimal customizationFee, BigDecimal discount, BigDecimal shippingFee,
                        BigDecimal grandTotal, String note) {
    }

    public record Line(String productName, String option, int quantity, BigDecimal unitPrice, BigDecimal lineTotal,
                       boolean gift) {
    }

    public record Payment(String method, BigDecimal amount, String status) {
    }

    public record Store(String name, String phone, String email, String address, String footer) {
    }

    private final NamedParameterJdbcTemplate jdbc;

    public OrderMailQuery(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** An online order of a customer with an email address, whose card was not sent yet. */
    public Optional<Order> pendingOrder(long invoiceId) {
        return jdbc.query("""
                SELECT i.invoice_id, i.invoice_code, i.created_at, c.full_name, COALESCE(NULLIF(c.email, ''), a.email) AS email,
                       partner.full_name AS partner_name, i.receiver_name, i.receiver_phone, i.receiver_full_address,
                       i.subtotal_amount, i.customization_fee, i.discount_amount, i.shipping_fee, i.grand_total, i.note
                FROM invoices i
                JOIN customer_profiles c ON c.customer_id = i.customer_id
                LEFT JOIN accounts a ON a.account_id = c.account_id
                LEFT JOIN couples cp ON cp.couple_id = i.couple_id
                LEFT JOIN customer_profiles partner ON partner.customer_id =
                     CASE WHEN cp.owner_customer_id = i.customer_id THEN cp.partner_customer_id ELSE cp.owner_customer_id END
                WHERE i.invoice_id = :invoiceId AND i.invoice_channel = 'online' AND i.thank_you_mail_sent_at IS NULL
                """, new MapSqlParameterSource("invoiceId", invoiceId), (rs, n) -> new Order(
                rs.getLong("invoice_id"), rs.getString("invoice_code"), rs.getTimestamp("created_at").toLocalDateTime(),
                rs.getString("full_name"), rs.getString("email"), rs.getString("partner_name"),
                rs.getString("receiver_name"), rs.getString("receiver_phone"), rs.getString("receiver_full_address"),
                rs.getBigDecimal("subtotal_amount"), rs.getBigDecimal("customization_fee"), rs.getBigDecimal("discount_amount"),
                rs.getBigDecimal("shipping_fee"), rs.getBigDecimal("grand_total"), rs.getString("note")))
                .stream().filter(order -> order.email() != null && !order.email().isBlank()).findFirst();
    }

    public List<Line> lines(long invoiceId) {
        return jdbc.query("""
                SELECT product_name_snapshot, option_snapshot, quantity, unit_price, line_total, is_gift
                FROM invoice_details WHERE invoice_id = :invoiceId ORDER BY is_gift, invoice_detail_id
                """, new MapSqlParameterSource("invoiceId", invoiceId), (rs, n) -> new Line(
                rs.getString("product_name_snapshot"), rs.getString("option_snapshot"), rs.getInt("quantity"),
                rs.getBigDecimal("unit_price"), rs.getBigDecimal("line_total"), rs.getBoolean("is_gift")));
    }

    public List<Payment> payments(long invoiceId) {
        return jdbc.query("""
                SELECT payment_method, amount, status FROM payment_transactions
                WHERE invoice_id = :invoiceId ORDER BY payment_transaction_id
                """, new MapSqlParameterSource("invoiceId", invoiceId),
                (rs, n) -> new Payment(rs.getString("payment_method"), rs.getBigDecimal("amount"), rs.getString("status")));
    }

    public Optional<Store> store() {
        return jdbc.query("""
                SELECT TOP 1 store_name, phone, email, address, receipt_footer FROM store_settings ORDER BY store_settings_id
                """, new MapSqlParameterSource(), (rs, n) -> new Store(rs.getString("store_name"), rs.getString("phone"),
                rs.getString("email"), rs.getString("address"), rs.getString("receipt_footer"))).stream().findFirst();
    }

    /** Marks the card as sent; false when another thread already did (only one email per order). */
    public boolean claim(long invoiceId, LocalDateTime now) {
        return jdbc.update("""
                UPDATE invoices SET thank_you_mail_sent_at = :now
                WHERE invoice_id = :invoiceId AND thank_you_mail_sent_at IS NULL
                """, new MapSqlParameterSource("invoiceId", invoiceId).addValue("now", now)) == 1;
    }

    /** The sending failed: the order can be sent again. */
    public void release(long invoiceId) {
        jdbc.update("UPDATE invoices SET thank_you_mail_sent_at = NULL WHERE invoice_id = :invoiceId",
                new MapSqlParameterSource("invoiceId", invoiceId));
    }
}
