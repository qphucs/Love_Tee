package com.lovetee.custom.repository;

import com.lovetee.custom.entity.CustomFeeRule;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface CustomFeeRuleRepository extends JpaRepository<CustomFeeRule, Integer> {

    List<CustomFeeRule> findAllByOrderByRuleIdAsc();

    List<CustomFeeRule> findByIsActiveTrueOrderByRuleIdAsc();
}
