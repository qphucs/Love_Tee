package com.lovetee.custom.dto.request;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.math.BigDecimal;

/** Body of PUT /admin/custom-fee-rules/{ruleId}. */
@Data
public class FeeRuleUpdateRequest {

    @NotBlank(message = "Vui lòng nhập tên loại phí")
    @Size(max = 100, message = "Tên loại phí tối đa 100 ký tự")
    private String ruleName;

    @NotNull(message = "Vui lòng nhập mức phí")
    @DecimalMin(value = "0", message = "Mức phí không được âm")
    @DecimalMax(value = "10000000", message = "Mức phí tối đa 10.000.000 ₫")
    @Digits(integer = 13, fraction = 0, message = "Mức phí phải là số nguyên (đồng)")
    private BigDecimal feeAmount;

    @NotNull(message = "Thiếu trạng thái bật/tắt")
    private Boolean isActive;
}
