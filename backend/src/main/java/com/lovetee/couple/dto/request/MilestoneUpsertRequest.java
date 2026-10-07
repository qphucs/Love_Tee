package com.lovetee.couple.dto.request;

import jakarta.validation.constraints.*;
import lombok.Data;

/** Body of POST /admin/milestones and PUT /admin/milestones/{id}. Fields depend on rewardType (AdminMilestoneService). */
@Data
public class MilestoneUpsertRequest {

    @NotBlank(message = "Vui lòng nhập tên cột mốc")
    @Size(max = 100, message = "Tên cột mốc tối đa 100 ký tự")
    private String milestoneName;

    @NotNull(message = "Vui lòng nhập số ngày")
    @Min(value = 1, message = "Số ngày từ 1 đến 36500")
    @Max(value = 36500, message = "Số ngày từ 1 đến 36500")
    private Integer requiredDays;

    @NotBlank(message = "Vui lòng chọn loại phần thưởng")
    private String rewardType;

    /** Required when rewardType = voucher. */
    private Integer voucherId;

    /** voucher: validity after claiming, default 30. */
    @Min(value = 1, message = "Thời hạn voucher từ 1 đến 365 ngày")
    @Max(value = 365, message = "Thời hạn voucher từ 1 đến 365 ngày")
    private Integer voucherValidDays;

    /** Required when rewardType = points. */
    @Min(value = 1, message = "Số điểm phải lớn hơn 0")
    @Max(value = 1000000, message = "Số điểm tối đa 1.000.000")
    private Integer rewardPoints;

    @Size(max = 255, message = "Mô tả tối đa 255 ký tự")
    private String description;

    private Boolean isActive;
}
