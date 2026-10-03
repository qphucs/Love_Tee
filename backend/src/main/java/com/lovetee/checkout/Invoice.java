package com.lovetee.checkout;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "invoices")
@Getter
@Setter
public class Invoice {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "invoice_id")
    private Integer invoiceId;

    @Column(name = "invoice_code")
    private String invoiceCode;

    @Column(name = "customer_id")
    private Integer customerId;

    @Column(name = "subtotal_amount")
    private BigDecimal subtotalAmount;

    @Column(name = "customization_fee")
    private BigDecimal customizationFee;

    @Column(name = "discount_amount")
    private BigDecimal discountAmount;

    @Column(name = "shipping_fee")
    private BigDecimal shippingFee;

    @Column(name = "grand_total")
    private BigDecimal grandTotal;

    @Column(name = "invoice_status")
    private String invoiceStatus = "completed";

    @Column(name = "created_at")
    private LocalDateTime createdAt = LocalDateTime.now();
}
