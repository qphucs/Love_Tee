package com.lovetee.couple.repository;

import com.lovetee.couple.entity.CoupleGreeting;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface CoupleGreetingRepository extends JpaRepository<CoupleGreeting, Integer> {

    List<CoupleGreeting> findByCoupleIdIn(Collection<Integer> coupleIds);

    List<CoupleGreeting> findByCoupleIdOrderBySentAtDesc(Integer coupleId);

    boolean existsByCoupleIdAndMomentDays(Integer coupleId, Integer momentDays);
}
