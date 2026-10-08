package com.lovetee.couple.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/**
 * couple_milestone_rewards: one row per couple and milestone reached (UQ_couple_milestone_rewards).
 * achieved_at = paired_at + required_days (the moment the milestone was reached, not when it was detected).
 */
@Entity
@Table(name = "couple_milestone_rewards")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CoupleMilestoneReward {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "reward_id")
    private Integer rewardId;

    @Column(name = "couple_id", nullable = false)
    private Integer coupleId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "milestone_id", nullable = false)
    private Milestone milestone;

    /** achieved, claimed, expired. */
    @Column(name = "status", nullable = false, length = 20)
    private String status;

    /** Voucher issued when a voucher reward is claimed. */
    @Column(name = "customer_voucher_id")
    private Integer customerVoucherId;

    @Column(name = "achieved_at", nullable = false)
    private LocalDateTime achievedAt;

    @Column(name = "claimed_at")
    private LocalDateTime claimedAt;

    /** Gift rewards: when the shop handed the gift over. */
    @Column(name = "fulfilled_at")
    private LocalDateTime fulfilledAt;
}
