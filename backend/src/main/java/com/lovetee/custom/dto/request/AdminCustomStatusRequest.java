package com.lovetee.custom.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.math.BigDecimal;

/** Body of PUT /admin/custom-requests/{id}/status. */
@Data
public class AdminCustomStatusRequest {

    /** reviewing | approved | revision_required | rejected | printing | completed */
    @NotBlank(message = "Vui lòng chọn trạng thái mới")
    private String status;

    /** Required for approved: final custom fee (0 - 2,000,000). */
    private BigDecimal extraFee;

    /** Required (min 5 characters) for revision_required and rejected. */
    @Size(max = 1000, message = "Ghi chú tối đa 1000 ký tự")
    private String staffNote;
}
