package com.lovetee.schedule;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface WorkScheduleRepository extends JpaRepository<WorkSchedule, Integer> {

    /** Schedules between two dates (inclusive); staffId / status null = all. */
    @Query("""
            SELECT s FROM WorkSchedule s
            WHERE s.workDate BETWEEN :from AND :to
              AND (:staffId IS NULL OR s.staffId = :staffId)
              AND (:status IS NULL OR s.status = :status)
            ORDER BY s.workDate, s.startTime, s.staffId
            """)
    List<WorkSchedule> search(@Param("from") LocalDate from, @Param("to") LocalDate to,
                              @Param("staffId") Integer staffId, @Param("status") String status);

    /** Pending and approved schedules of one staff member on one day (for the overlap check). */
    @Query("SELECT s FROM WorkSchedule s WHERE s.staffId = :staffId AND s.workDate = :day AND s.status IN ('pending', 'approved')")
    List<WorkSchedule> activeOf(@Param("staffId") Integer staffId, @Param("day") LocalDate day);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM WorkSchedule s WHERE s.scheduleId = :id")
    Optional<WorkSchedule> findForUpdate(@Param("id") Integer id);

    List<WorkSchedule> findByStatusOrderByWorkDateAscStartTimeAsc(String status);
}
