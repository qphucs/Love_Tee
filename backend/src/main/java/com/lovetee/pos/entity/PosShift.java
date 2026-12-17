package com.lovetee.pos.entity;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * pos_shifts: a cash-desk shift of one staff member (closed_at NULL = open; UX_pos_shifts_staff_open allows at most one
 * open shift per staff member). Counter invoices and returns made during the shift carry its shift_id.
 */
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

    @Column(name = "staff_id", nullable = false)
    private Integer staffId;

    @Column(name = "opened_at", nullable = false, updatable = false)
    private LocalDateTime openedAt;

    @Column(name = "closed_at")
    private LocalDateTime closedAt;

    /** Cash in the drawer when the shift was opened. */
    @Column(name = "initial_cash", nullable = false, precision = 15, scale = 2)
    private BigDecimal initialCash;

    /** Set when closing: initial cash + cash taken − cash given back for returns during the shift. */
    @Column(name = "expected_cash", precision = 15, scale = 2)
    private BigDecimal expectedCash;

    /** Counted when closing. */
    @Column(name = "actual_cash", precision = 15, scale = 2)
    private BigDecimal actualCash;

    /** Reason of a difference between the counted and the expected cash (required then), or any remark. */
    @Column(name = "note", columnDefinition = "NVARCHAR(MAX)")
    private String note;

    /** The approved work schedule this shift was opened for (null: admin, or before schedules existed). */
    @Column(name = "schedule_id")
    private Integer scheduleId;

    /** Set once the admin was told the shift is still open 2 hours after its schedule ended. */
    @Column(name = "overdue_notified_at")
    private LocalDateTime overdueNotifiedAt;

    public boolean isOpen() {
        return closedAt == null;
    }
}
