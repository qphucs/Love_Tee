package com.lovetee.schedule;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;

public interface TimesheetAdjustmentRepository extends JpaRepository<TimesheetAdjustment, Integer> {

    List<TimesheetAdjustment> findByWorkDateBetweenOrderByWorkDateAscAdjustmentIdAsc(LocalDate from, LocalDate to);
}
