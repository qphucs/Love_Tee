package com.lovetee.myaccount.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** love_id_changes: one row per change of an ID LoveTee (at most 3 a day per customer). */
@Entity
@Table(name = "love_id_changes")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class LoveIdChange {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "change_id")
    private Integer changeId;

    @Column(name = "customer_id", nullable = false)
    private Long customerId;

    @Column(name = "old_love_id", length = 12)
    private String oldLoveId;

    @Column(name = "new_love_id", nullable = false, length = 12)
    private String newLoveId;

    @Column(name = "changed_at", nullable = false)
    private LocalDateTime changedAt;
}
