package com.lovetee.couple.repository;

import com.lovetee.couple.entity.Milestone;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;

@Repository
public interface MilestoneRepository extends JpaRepository<Milestone, Integer>, JpaSpecificationExecutor<Milestone> {

    List<Milestone> findByIsActiveTrueOrderByRequiredDaysAsc();

    List<Milestone> findAllByOrderByRequiredDaysAscMilestoneIdAsc();

    /** Another active milestone with the same number of days (UX_milestones_required_days_active). */
    @Query("""
            SELECT COUNT(m) > 0 FROM Milestone m
            WHERE m.isActive = true AND m.requiredDays = :requiredDays
              AND (:excludeId IS NULL OR m.milestoneId <> :excludeId)
            """)
    boolean existsActiveWithDays(@Param("requiredDays") Integer requiredDays, @Param("excludeId") Integer excludeId);

    List<Milestone> findByVoucherIdIn(Collection<Integer> voucherIds);

    List<Milestone> findByVoucherIdAndIsActiveTrue(Integer voucherId);
}
