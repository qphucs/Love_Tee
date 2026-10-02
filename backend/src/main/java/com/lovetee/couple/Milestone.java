package com.lovetee.couple;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "milestones")
@Getter
@Setter
public class Milestone {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "milestone_id")
    private Integer milestoneId;

    @Column(name = "title")
    private String title;

    @Column(name = "required_days")
    private Integer requiredDays;

    @Column(name = "reward_type")
    private String rewardType;

    @Column(name = "voucher_id")
    private Integer voucherId;
}
