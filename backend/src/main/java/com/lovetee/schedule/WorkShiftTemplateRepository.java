package com.lovetee.schedule;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface WorkShiftTemplateRepository extends JpaRepository<WorkShiftTemplate, Integer> {

    List<WorkShiftTemplate> findAllByOrderByStartTimeAscTemplateIdAsc();
}
