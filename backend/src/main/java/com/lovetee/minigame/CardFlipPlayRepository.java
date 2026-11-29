package com.lovetee.minigame;

import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface CardFlipPlayRepository extends JpaRepository<CardFlipPlay, Long> {
    Optional<CardFlipPlay> findByCustomerIdAndPlayedOn(Integer customerId, LocalDate playedOn);
    List<CardFlipPlay> findTop7ByCustomerIdOrderByPlayedOnDesc(Integer customerId);
}
