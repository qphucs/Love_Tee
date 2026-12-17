package com.lovetee.schedule;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalTime;

/** work_shift_templates (migration 037): a named shift of the day, e.g. "Ca sáng" 08:00–16:00. */
@Entity
@Table(name = "work_shift_templates")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class WorkShiftTemplate {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "template_id")
    private Integer templateId;

    @Column(name = "name", nullable = false, length = 50)
    private String name;

    @Column(name = "start_time", nullable = false)
    private LocalTime startTime;

    @Column(name = "end_time", nullable = false)
    private LocalTime endTime;

    @Column(name = "is_active", nullable = false)
    @Builder.Default
    private Boolean isActive = true;
}
