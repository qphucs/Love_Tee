package com.lovetee.schedule;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDate;
import java.time.LocalDateTime;

/** timesheet_adjustments (migration 037): minutes the admin adds (+) or takes off (−) a day's work, with the reason. */
@Entity
@Table(name = "timesheet_adjustments")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class TimesheetAdjustment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "adjustment_id")
    private Integer adjustmentId;

    @Column(name = "staff_id", nullable = false)
    private Integer staffId;

    @Column(name = "work_date", nullable = false)
    private LocalDate workDate;

    @Column(name = "minutes", nullable = false)
    private Integer minutes;

    @Column(name = "reason", nullable = false, length = 255)
    private String reason;

    @Column(name = "created_by_account_id", nullable = false)
    private Integer createdByAccountId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;
}
