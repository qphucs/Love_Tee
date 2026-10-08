package com.lovetee.couple.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

/** Body of PUT /couples/{coupleId}/name: either member renames the couple (paired_at is never edited). */
@Data
public class UpdateCoupleRequest {

    @NotBlank(message = "Vui lòng nhập tên cặp đôi")
    @Size(max = 50, message = "Tên cặp đôi tối đa 50 ký tự")
    private String coupleName;
}
