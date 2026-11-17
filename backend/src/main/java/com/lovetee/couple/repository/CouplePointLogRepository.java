package com.lovetee.couple.repository;

import com.lovetee.couple.entity.CouplePointLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface CouplePointLogRepository extends JpaRepository<CouplePointLog, Integer> {

    List<CouplePointLog> findByCoupleIdOrderByCreatedAtDescLogIdDesc(Integer coupleId);
}
