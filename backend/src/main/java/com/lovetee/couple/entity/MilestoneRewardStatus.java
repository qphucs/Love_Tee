package com.lovetee.couple.entity;

/** couple_milestone_rewards.status (CK_couple_milestone_rewards_status). */
public enum MilestoneRewardStatus {
    /** Reached, waiting to be claimed. */
    ACHIEVED("achieved"),
    CLAIMED("claimed"),
    /** Not claimed before the couple broke up. */
    EXPIRED("expired");

    private final String code;

    MilestoneRewardStatus(String code) {
        this.code = code;
    }

    public String getCode() {
        return code;
    }

    public boolean is(String status) {
        return code.equals(status);
    }
}
