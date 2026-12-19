package com.lovetee.pos.repository;

import com.lovetee.pos.entity.PosCashMovement;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.util.List;

@Repository
public interface PosCashMovementRepository extends JpaRepository<PosCashMovement, Integer> {

    /** Movements of a shift, oldest first. */
    List<PosCashMovement> findByShiftIdOrderByCreatedAtAscMovementIdAsc(Integer shiftId);

    /** Sum of one direction ("in" or "out") of a shift, 0 when none. */
    @Query("SELECT COALESCE(SUM(m.amount), 0) FROM PosCashMovement m WHERE m.shiftId = :shiftId AND m.movementType = :type")
    BigDecimal totalOf(@Param("shiftId") Integer shiftId, @Param("type") String type);
}
