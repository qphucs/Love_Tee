package com.lovetee.voucher.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.math.BigDecimal;

@Entity
@Table(name = "invoice_vouchers")
@Getter
@Setter
public class InvoiceVoucher {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "invoice_voucher_id")
    private Integer invoiceVoucherId;

    @Column(name = "invoice_id")
    private Integer invoiceId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "voucher_id")
    private Voucher voucher;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "customer_voucher_id")
    private CustomerVoucher customerVoucher;

    @Column(name = "discount_amount")
    private BigDecimal discountAmount;
}
