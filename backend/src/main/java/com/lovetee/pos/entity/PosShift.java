package com.lovetee.pos.entity;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/** pos_shifts: a cash-desk shift of one staff member in one store (closed_at NULL = open, at most one per staff). */
@Entity
@Table(name = "pos_shifts")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PosShift {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "shift_id")
    private Integer shiftId;

    @Column(name = "store_id", nullable = false)
    private Integer storeId;

    @Column(name = "staff_id", nullable = false)
    private Integer staffId;

    @Column(name = "opened_at", nullable = false, updatable = false)
    private LocalDateTime openedAt;

    @Column(name = "closed_at")
    private LocalDateTime closedAt;

    @Column(name = "initial_cash", nullable = false, precision = 15, scale = 2)
    private BigDecimal initialCash;

    /** Set when closing: initial cash + cash taken during the shift. */
    @Column(name = "expected_cash", precision = 15, scale = 2)
    private BigDecimal expectedCash;

    /** Counted by the staff member when closing. */
    @Column(name = "actual_cash", precision = 15, scale = 2)
    private BigDecimal actualCash;

    @Column(name = "note", columnDefinition = "NVARCHAR(MAX)")
    private String note;

    public boolean isOpen() {
        return closedAt == null;
    }
}
