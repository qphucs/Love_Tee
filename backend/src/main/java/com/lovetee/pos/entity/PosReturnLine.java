package com.lovetee.pos.entity;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;

/** pos_return_lines: a quantity of one invoice line given back and its value. */
@Entity
@Table(name = "pos_return_lines")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PosReturnLine {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "return_line_id")
    private Integer returnLineId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "return_id", nullable = false)
    private PosReturn posReturn;

    @Column(name = "invoice_detail_id", nullable = false)
    private Long invoiceDetailId;

    @Column(name = "variant_id", nullable = false)
    private Integer variantId;

    @Column(name = "quantity", nullable = false)
    private Integer quantity;

    @Column(name = "returned_value", nullable = false, precision = 15, scale = 2)
    private BigDecimal returnedValue;
}
