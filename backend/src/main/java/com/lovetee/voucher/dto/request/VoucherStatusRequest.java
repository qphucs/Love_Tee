package com.lovetee.voucher.dto.request;

import jakarta.validation.constraints.NotNull;
import lombok.Data;

/** Body of PUT /admin/vouchers/{id}/status. */
@Data
public class VoucherStatusRequest {

    @NotNull(message = "Thiếu trạng thái bật/tắt")
    private Boolean isActive;
}
