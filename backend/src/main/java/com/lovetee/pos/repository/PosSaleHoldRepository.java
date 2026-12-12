package com.lovetee.pos.repository;

import com.lovetee.pos.entity.PosSaleHold;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface PosSaleHoldRepository extends JpaRepository<PosSaleHold, Integer> {

    Optional<PosSaleHold> findByStaffIdAndHoldKey(Integer staffId, String holdKey);

    /** Sales of the seller still open (not paid, not closed), oldest first. */
    List<PosSaleHold> findByStaffIdAndClosedAtIsNullOrderByCreatedAtAsc(Integer staffId);
}
