package com.lovetee.couple.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

/**
 * Body of POST /couples: creates a pending couple and invites the partner by their ID LoveTee ("LT-XXXXXX", shown in
 * the partner's profile). The love-day count starts on the day the partner accepts, so no anniversary date is taken
 * from the customer. Invitations by phone number (couples.invited_phone) are kept for old data only.
 */
@Data
public class CreateCoupleRequest {

    @NotBlank(message = "Vui lòng nhập tên cặp đôi")
    @Size(max = 50, message = "Tên cặp đôi tối đa 50 ký tự")
    private String coupleName;

    @NotBlank(message = "Vui lòng nhập ID LoveTee của người ấy")
    @Size(max = 20, message = "ID LoveTee có dạng LT-XXXXXX")
    private String loveId;
}
