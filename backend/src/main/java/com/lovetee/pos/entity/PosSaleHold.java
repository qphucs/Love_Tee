package com.lovetee.pos.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/**
 * pos_sale_holds: one counter sale (tab) of a staff member held for 30 minutes. expires_at passed → no payment until the
 * seller extends it. closed_at set when the sale is paid or the tab is closed. Holds no stock.
 */
@Entity
@Table(name = "pos_sale_holds")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PosSaleHold {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "hold_id")
    private Integer holdId;

    @Column(name = "staff_id", nullable = false)
    private Integer staffId;

    /** The tab's id in the browser (unique per staff member). */
    @Column(name = "hold_key", nullable = false, length = 64)
    private String holdKey;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "expires_at", nullable = false)
    private LocalDateTime expiresAt;

    @Column(name = "extended_count", nullable = false)
    private int extendedCount;

    @Column(name = "closed_at")
    private LocalDateTime closedAt;
}
