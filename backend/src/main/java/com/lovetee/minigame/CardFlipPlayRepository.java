package com.lovetee.minigame;

import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDate;
import java.util.List;

public interface CardFlipPlayRepository extends JpaRepository<CardFlipPlay, Long> {
    List<CardFlipPlay> findByCustomerIdAndPlayedOnOrderByPlayNo(Integer customerId, LocalDate playedOn);
    long countByCustomerIdAndPlayedOn(Integer customerId, LocalDate playedOn);
    List<CardFlipPlay> findTop9ByCustomerIdOrderByPlayedAtDescPlayIdDesc(Integer customerId);
}
