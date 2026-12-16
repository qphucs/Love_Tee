package com.lovetee.pos.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.Generated;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * pos_returns (migration 015): goods of a counter invoice brought back. shift_id: the cash-desk shift of returns made
 * before shifts were dropped (NULL since migration 021).
 * returnedValue = value of the goods given back; refundAmount = money given back (cash / bank transfer) after an
 * exchange took its part; exchangeInvoiceId = the new invoice of an exchange.
 */
@Entity
@Table(name = "pos_returns")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PosReturn {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "return_id")
    private Integer returnId;

    /** TH000001: PERSISTED computed column, read back after the insert. */
    @Generated
    @Column(name = "return_code", insertable = false, updatable = false)
    private String returnCode;

    @Column(name = "invoice_id", nullable = false)
    private Integer invoiceId;

    @Column(name = "shift_id")
    private Integer shiftId;

    @Column(name = "staff_id", nullable = false)
    private Integer staffId;

    @Column(name = "returned_value", nullable = false, precision = 15, scale = 2)
    private BigDecimal returnedValue;

    @Column(name = "refund_amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal refundAmount;

    /** cash | bank_transfer; null when nothing is given back (exchange for goods of the same or a higher value). */
    @Column(name = "refund_method", length = 20)
    private String refundMethod;

    @Column(name = "exchange_invoice_id")
    private Integer exchangeInvoiceId;

    @Column(name = "reason", nullable = false, length = 255)
    private String reason;

    /** Online return: the shipping fee given back with the goods (part of returnedValue). */
    @Column(name = "shipping_refund", nullable = false, precision = 15, scale = 2)
    @Builder.Default
    private BigDecimal shippingRefund = BigDecimal.ZERO;

    /** The shop was at fault (wrong item, defect): required to take back a custom-printed shirt. */
    @Column(name = "shop_fault", nullable = false)
    @Builder.Default
    private Boolean shopFault = false;

    /** Online return: its refund slip (invoice_refunds). */
    @Column(name = "refund_id")
    private Integer refundId;

    @Column(name = "created_by_account_id", nullable = false)
    private Integer createdByAccountId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @OneToMany(mappedBy = "posReturn", cascade = CascadeType.ALL, orphanRemoval = true)
    @Builder.Default
    private List<PosReturnLine> lines = new ArrayList<>();

    public void addLine(PosReturnLine line) {
        line.setPosReturn(this);
        lines.add(line);
    }
}
