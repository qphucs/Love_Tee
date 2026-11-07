package com.lovetee.couple.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.time.LocalDate;

/**
 * Body of POST /couples: creates a pending couple and invites the partner by their ID LoveTee ("LT-XXXXXX", shown in
 * the partner's profile). The inviter selects the relationship start date; paired_at remains the acceptance timestamp.
 * Invitations by phone number (couples.invited_phone) are kept for old data only.
 */
@Data
public class CreateCoupleRequest {

    @NotBlank(message = "Vui lòng nhập tên cặp đôi")
    @Size(max = 50, message = "Tên cặp đôi tối đa 50 ký tự")
    private String coupleName;

    @NotBlank(message = "Vui lòng nhập ID LoveTee của người ấy")
    @Size(max = 20, message = "ID LoveTee có dạng LT-XXXXXX")
    private String loveId;

    @NotNull(message = "Vui lòng chọn ngày bắt đầu yêu")
    @PastOrPresent(message = "Ngày bắt đầu yêu không được ở tương lai")
    private LocalDate anniversaryDate;
}
