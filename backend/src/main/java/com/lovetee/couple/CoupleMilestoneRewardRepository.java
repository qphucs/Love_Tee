package com.lovetee.couple;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface CoupleMilestoneRewardRepository extends JpaRepository<CoupleMilestoneReward, Integer> {
    Optional<CoupleMilestoneReward> findByRewardIdAndCoupleId(Integer rewardId, Integer coupleId);
}
