package com.lovetee.couple.repository;

import com.lovetee.couple.entity.CoupleMilestoneReward;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface CoupleMilestoneRewardRepository extends JpaRepository<CoupleMilestoneReward, Integer> {

    @Query("""
            SELECT r FROM CoupleMilestoneReward r JOIN FETCH r.milestone
            WHERE r.coupleId = :coupleId
            ORDER BY r.milestone.requiredDays, r.rewardId
            """)
    List<CoupleMilestoneReward> findByCoupleIdWithMilestone(@Param("coupleId") Integer coupleId);

    @Query("SELECT r.milestone.milestoneId FROM CoupleMilestoneReward r WHERE r.coupleId = :coupleId")
    List<Integer> findMilestoneIdsOfCouple(@Param("coupleId") Integer coupleId);

    /** Couple of a reward without loading the entity (it is locked and read afterwards). */
    @Query("SELECT r.coupleId FROM CoupleMilestoneReward r WHERE r.rewardId = :rewardId")
    Optional<Integer> findCoupleIdOf(@Param("rewardId") Integer rewardId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT r FROM CoupleMilestoneReward r WHERE r.rewardId = :rewardId")
    Optional<CoupleMilestoneReward> findForUpdate(@Param("rewardId") Integer rewardId);

    boolean existsByCoupleId(Integer coupleId);

    boolean existsByMilestoneMilestoneId(Integer milestoneId);

    /** Unclaimed rewards of a couple that broke up. */
    @Modifying
    @Query("UPDATE CoupleMilestoneReward r SET r.status = 'expired' WHERE r.coupleId = :coupleId AND r.status = 'achieved'")
    int expireAchievedOfCouple(@Param("coupleId") Integer coupleId);

    /** [milestoneId, achieved (all rows), claimed] per milestone. */
    @Query("""
            SELECT r.milestone.milestoneId, COUNT(r), SUM(CASE WHEN r.status = 'claimed' THEN 1 ELSE 0 END)
            FROM CoupleMilestoneReward r
            WHERE r.milestone.milestoneId IN :milestoneIds
            GROUP BY r.milestone.milestoneId
            """)
    List<Object[]> countByMilestone(@Param("milestoneIds") Collection<Integer> milestoneIds);

    /** [coupleId, achieved (all rows), claimed] per couple. */
    @Query("""
            SELECT r.coupleId, COUNT(r), SUM(CASE WHEN r.status = 'claimed' THEN 1 ELSE 0 END)
            FROM CoupleMilestoneReward r
            WHERE r.coupleId IN :coupleIds
            GROUP BY r.coupleId
            """)
    List<Object[]> countByCouple(@Param("coupleIds") Collection<Integer> coupleIds);
}
