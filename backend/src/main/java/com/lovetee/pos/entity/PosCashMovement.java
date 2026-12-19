package com.lovetee.pos.entity;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * pos_cash_movements: cash put into ("in", thu) or taken out of ("out", chi) the drawer during a shift without an
 * invoice: delivery fee paid to a courier, bags bought, change brought in. The amount is always positive; the type
 * says the direction. Rows of a closed shift never change.
 */
@Entity
@Table(name = "pos_cash_movements")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PosCashMovement {

    public static final String IN = "in";
    public static final String OUT = "out";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "movement_id")
    private Integer movementId;

    @Column(name = "shift_id", nullable = false, updatable = false)
    private Integer shiftId;

    @Column(name = "movement_type", nullable = false, updatable = false, length = 10)
    private String movementType;

    @Column(name = "amount", nullable = false, updatable = false, precision = 15, scale = 2)
    private BigDecimal amount;

    @Column(name = "reason", nullable = false, updatable = false, length = 200)
    private String reason;

    /** Staff member who recorded it (the seller, or the admin). */
    @Column(name = "created_by", nullable = false, updatable = false)
    private Integer createdBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;
}
