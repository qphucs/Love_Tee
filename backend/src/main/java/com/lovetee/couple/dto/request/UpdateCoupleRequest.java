package com.lovetee.couple.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

/** Body of PUT /couples/{coupleId}: only the couple name can change (the love date is never edited). */
@Data
public class UpdateCoupleRequest {

    @NotBlank(message = "Vui lòng nhập tên cặp đôi")
    @Size(max = 100, message = "Tên cặp đôi tối đa 100 ký tự")
    private String coupleName;
}
