package com.lovetee.dashboard;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Map;

@Repository
public class AdminRepository {
    @Autowired
    private JdbcTemplate jdbcTemplate;

    public List<Map<String, Object>> getInvoices() {
        return jdbcTemplate.queryForList("SELECT invoice_id AS id, invoice_code AS code, invoice_channel AS channel, buyer_name AS buyerName, receiver_name AS receiverName, subtotal_amount AS subtotal, grand_total AS grandTotal, invoice_status AS status, payment_status AS paymentStatus, created_at AS createdAt FROM invoices");
    }

    public Map<String, Object> getDashboardSummary() {
        return jdbcTemplate.queryForMap(
            "SELECT " +
            "(SELECT COUNT(*) FROM invoices) AS totalOrders, " +
            "(SELECT ISNULL(SUM(grand_total), 0) FROM invoices WHERE payment_status = 'paid') AS totalRevenue, " +
            "(SELECT COUNT(*) FROM customer_profiles) AS totalCustomers, " +
            "(SELECT COUNT(*) FROM products) AS totalProducts"
        );
    }
}
