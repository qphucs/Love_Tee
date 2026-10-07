package com.lovetee.custom.entity;

import java.util.Arrays;
import java.util.EnumSet;
import java.util.Optional;
import java.util.Set;

/** custom_requests.status (CK_custom_requests_status). */
public enum CustomRequestStatus {
    SUBMITTED("submitted", "Chờ duyệt"),
    REVIEWING("reviewing", "Đang xem xét"),
    REVISION_REQUIRED("revision_required", "Cần chỉnh sửa"),
    APPROVED("approved", "Đã duyệt"),
    REJECTED("rejected", "Bị từ chối"),
    PRINTING("printing", "Đang in"),
    COMPLETED("completed", "Hoàn thành"),
    CANCELLED("cancelled", "Đã hủy"),
    EXPIRED("expired", "Hết hạn báo giá");

    /** Requests the customer is still waiting on; limited per customer (max-open-requests-per-customer). */
    public static final Set<CustomRequestStatus> OPEN = EnumSet.of(SUBMITTED, REVIEWING, REVISION_REQUIRED);

    /** No transition leaves these statuses. */
    public static final Set<CustomRequestStatus> FINAL = EnumSet.of(REJECTED, COMPLETED, CANCELLED);

    private final String code;
    private final String label;

    CustomRequestStatus(String code, String label) {
        this.code = code;
        this.label = label;
    }

    public String getCode() {
        return code;
    }

    public String getLabel() {
        return label;
    }

    public static Optional<CustomRequestStatus> fromCode(String code) {
        return Arrays.stream(values()).filter(status -> status.code.equalsIgnoreCase(code)).findFirst();
    }

    public static CustomRequestStatus requireCode(String code) {
        return fromCode(code).orElseThrow(() -> new IllegalArgumentException("Unknown custom request status: " + code));
    }
}
