package com.lovetee.couple.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** milestones: a love-day milestone and the reward a couple receives when reaching it. */
@Entity
@Table(name = "milestones")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Milestone {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "milestone_id")
    private Integer milestoneId;

    /** CM001: PERSISTED computed column (migration 005), read back after the insert, never written. */
    @org.hibernate.annotations.Generated
    @Column(name = "milestone_code", insertable = false, updatable = false)
    private String milestoneCode;

    @Column(name = "milestone_name", nullable = false, length = 100)
    private String milestoneName;

    @Column(name = "required_days", nullable = false)
    private Integer requiredDays;

    /** voucher | points | gift (CK_milestones_reward_type). */
    @Column(name = "reward_type", nullable = false, length = 20)
    private String rewardType;

    /** Template voucher, required when rewardType = voucher. */
    @Column(name = "voucher_id")
    private Integer voucherId;

    @Column(name = "description", length = 255)
    private String description;

    @Column(name = "is_active", nullable = false)
    @Builder.Default
    private Boolean isActive = true;

    /** Couple points added when claimed, required when rewardType = points. */
    @Column(name = "reward_points")
    private Integer rewardPoints;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @PrePersist
    protected void onCreate() {
        LocalDateTime now = LocalDateTime.now();
        createdAt = now;
        updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = LocalDateTime.now();
    }

    public MilestoneRewardType rewardTypeEnum() {
        return MilestoneRewardType.fromCode(rewardType);
    }
}
