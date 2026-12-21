package com.lovetee.schedule;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

/**
 * work_schedules (migration 037): one staff member working one shift on one day. Only the admin places it (approved
 * at once); "pending" rows are left from the old self-registration and can only be removed. Times are copied from the template, so
 * editing a template never moves shifts already planned.
 */
@Entity
@Table(name = "work_schedules")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class WorkSchedule {

    public static final String PENDING = "pending";
    public static final String APPROVED = "approved";
    public static final String REJECTED = "rejected";
    public static final String CANCELLED = "cancelled";
    public static final String BY_ADMIN = "admin";
    public static final String BY_STAFF = "staff";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "schedule_id")
    private Integer scheduleId;

    @Column(name = "staff_id", nullable = false)
    private Integer staffId;

    @Column(name = "work_date", nullable = false)
    private LocalDate workDate;

    @Column(name = "template_id")
    private Integer templateId;

    @Column(name = "shift_name", nullable = false, length = 50)
    private String shiftName;

    @Column(name = "start_time", nullable = false)
    private LocalTime startTime;

    @Column(name = "end_time", nullable = false)
    private LocalTime endTime;

    @Column(name = "status", nullable = false, length = 20)
    private String status;

    @Column(name = "source", nullable = false, length = 10)
    private String source;

    @Column(name = "note", length = 255)
    private String note;

    @Column(name = "decided_by_account_id")
    private Integer decidedByAccountId;

    @Column(name = "decided_at")
    private LocalDateTime decidedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    public LocalDateTime startsAt() {
        return workDate.atTime(startTime);
    }

    public LocalDateTime endsAt() {
        return workDate.atTime(endTime);
    }

    public boolean isActive() {
        return PENDING.equals(status) || APPROVED.equals(status);
    }
}
