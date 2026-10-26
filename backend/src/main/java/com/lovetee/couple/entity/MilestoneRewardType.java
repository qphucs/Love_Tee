package com.lovetee.couple.entity;

import java.util.Arrays;

/** milestones.reward_type (CK_milestones_reward_type). */
public enum MilestoneRewardType {
    VOUCHER("voucher", "Voucher"),
    POINTS("points", "Điểm chung"),
    GIFT("gift", "Quà tặng");

    private final String code;
    private final String label;

    MilestoneRewardType(String code, String label) {
        this.code = code;
        this.label = label;
    }

    public String getCode() {
        return code;
    }

    public String getLabel() {
        return label;
    }

    public boolean is(String rewardType) {
        return code.equals(rewardType);
    }

    public static MilestoneRewardType fromCode(String code) {
        return Arrays.stream(values()).filter(type -> type.code.equals(code)).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Unknown milestone reward type: " + code));
    }

    public static boolean isValid(String code) {
        return Arrays.stream(values()).anyMatch(type -> type.code.equals(code));
    }
}
