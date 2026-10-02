package com.lovetee.couple;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.time.LocalDateTime;

@Entity
@Table(name = "couple_milestone_rewards")
@Getter
@Setter
public class CoupleMilestoneReward {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "reward_id")
    private Integer rewardId;

    @Column(name = "couple_id")
    private Integer coupleId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "milestone_id")
    private Milestone milestone;

    @Column(name = "status")
    private String status; // pending, achieved, claimed

    @Column(name = "customer_voucher_id")
    private Integer customerVoucherId;

    @Column(name = "achieved_at")
    private LocalDateTime achievedAt;

    @Column(name = "claimed_at")
    private LocalDateTime claimedAt;
}
