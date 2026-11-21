package com.lovetee.v2.shop;

import com.lovetee.common.response.ApiVersion;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.couple.dto.request.CreateCoupleRequest;
import com.lovetee.couple.dto.request.UpdateCoupleRequest;
import com.lovetee.couple.dto.request.UpdateCoupleProfileRequest;
import com.lovetee.couple.dto.response.CheckMilestonesResponse;
import com.lovetee.couple.dto.response.ClaimRewardResponse;
import com.lovetee.couple.dto.response.MyCoupleResponse;
import com.lovetee.couple.dto.response.ReceivedInvitationResponse;
import com.lovetee.couple.service.CoupleInvitationService;
import com.lovetee.couple.service.CoupleService;
import com.lovetee.couple.service.CoupleProfileService;
import com.lovetee.couple.service.MilestoneService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.http.MediaType;

import java.net.URI;
import java.util.List;
import java.util.Map;
import java.io.IOException;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import io.swagger.v3.oas.annotations.responses.ApiResponse;

/** API v2, Love Day: invitations, the couple, its milestones and rewards. Actions are POST .../actions/{name}. */
@Tag(name = ApiDocGroups.COUPLE, description = ApiDocGroups.COUPLE_DESC)
@RestController
@RequestMapping(ApiVersion.V2)
@RequiredArgsConstructor
public class CoupleV2Controller {

    private final CoupleService coupleService;
    private final CoupleProfileService coupleProfileService;
    private final CoupleInvitationService invitationService;
    private final MilestoneService milestoneService;
    private final SecurityUtils securityUtils;

    private Integer customerId() {
        return securityUtils.getCurrentCustomerId().intValue();
    }

    /** The active couple, or the invitation the customer sent; 204 when there is none. */
    @Operation(summary = "Cặp đôi của tôi",
            description = "204 khi chưa có cặp đôi (v1 trả data = null). v1: GET /me/couple",
            responses = {@ApiResponse(responseCode = "200", description = "Thành công"), @ApiResponse(responseCode = "204", description = "Không có nội dung")})
    @GetMapping("/me/couple")
    public ResponseEntity<MyCoupleResponse> myCouple() {
        MyCoupleResponse couple = coupleService.getMyCouple(customerId());
        return couple == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(couple);
    }

    /** Invitations sent to the customer and still open. */
    @Operation(summary = "Lời mời ghép đôi gửi đến tôi",
            description = "Mảng lời mời. v1: GET /me/couple-invitations ({ invitations, serverNow })")
    @GetMapping("/me/couple-invitations")
    public List<ReceivedInvitationResponse> invitations() {
        return invitationService.received(customerId()).invitations();
    }

    /** Invites a partner by ID LoveTee: 201 with the pending couple (same rules as the v1 lookup and invitation). */
    @Operation(summary = "Gửi lời mời ghép đôi",
            description = "201. Mời bằng ID LoveTee { coupleName, loveId }; ID không có → 404, ID của mình → 400, quá 20 lần mỗi giờ → 429. v1: POST /couples",
            responses = {@ApiResponse(responseCode = "201", description = "Đã tạo (header Location trỏ tới tài nguyên mới)")})
    @PostMapping("/couples")
    public ResponseEntity<MyCoupleResponse> invite(@Valid @RequestBody CreateCoupleRequest request) {
        return ResponseEntity.created(URI.create(ApiVersion.V2 + "/me/couple")).body(invitationService.invite(customerId(), request));
    }

    /** Renames the couple (coupleName). */
    @Operation(summary = "Đặt tên cặp đôi",
            description = "PATCH { coupleName }. v1: PUT /couples/{id}/name")
    @PatchMapping("/couples/{coupleId}")
    public MyCoupleResponse rename(@PathVariable Integer coupleId, @Valid @RequestBody UpdateCoupleRequest request) {
        return coupleService.rename(customerId(), coupleId, request);
    }

    @Operation(summary = "Cập nhật ngày bắt đầu yêu")
    @PutMapping("/couples/{coupleId}/profile")
    public MyCoupleResponse updateProfile(@PathVariable Integer coupleId,
                                          @Valid @RequestBody UpdateCoupleProfileRequest request) {
        return coupleProfileService.updateAnniversaryDate(customerId(), coupleId, request.anniversaryDate());
    }

    @Operation(summary = "Tải ảnh cặp đôi lên", description = "multipart file: JPG, PNG hoặc WEBP; tối đa 5 MB; tối thiểu 200×200 px.")
    @PostMapping(value = "/couples/{coupleId}/photo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public Map<String, String> uploadPhoto(@PathVariable Integer coupleId, @RequestParam("file") MultipartFile file)
            throws IOException {
        return Map.of("couplePhotoUrl", coupleProfileService.uploadPhoto(customerId(), coupleId, file));
    }

    @Operation(summary = "Gỡ ảnh cặp đôi")
    @DeleteMapping("/couples/{coupleId}/photo")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deletePhoto(@PathVariable Integer coupleId) {
        coupleProfileService.deletePhoto(customerId(), coupleId);
    }

    @Operation(summary = "Chấp nhận lời mời",
            description = "v1: POST /couples/{id}/accept")
    @PostMapping("/couples/{coupleId}/actions/accept")
    public MyCoupleResponse accept(@PathVariable Integer coupleId) {
        return invitationService.accept(customerId(), coupleId);
    }

    @Operation(summary = "Từ chối lời mời",
            description = "204. v1: POST /couples/{id}/decline")
    @PostMapping("/couples/{coupleId}/actions/decline")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void decline(@PathVariable Integer coupleId) {
        invitationService.decline(customerId(), coupleId);
    }

    /** The inviter withdraws the pending invitation. */
    @Operation(summary = "Huỷ lời mời mình đã gửi",
            description = "204. v1: POST /couples/{id}/cancel")
    @PostMapping("/couples/{coupleId}/actions/cancel")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancel(@PathVariable Integer coupleId) {
        invitationService.cancel(customerId(), coupleId);
    }

    /** The couple is archived (the counter stops, nothing is deleted). */
    @Operation(summary = "Rời cặp đôi",
            description = "204, cặp đôi chuyển sang lưu trữ. v1: POST /couples/{id}/leave")
    @PostMapping("/couples/{coupleId}/actions/leave")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void leave(@PathVariable Integer coupleId) {
        coupleService.leave(customerId(), coupleId);
    }

    /** Grants the milestones the couple has reached and returns the new rewards. */
    @Operation(summary = "Kiểm tra cột mốc vừa đạt",
            description = "v1: POST /couples/{id}/check-milestones")
    @PostMapping("/couples/{coupleId}/actions/check-milestones")
    public CheckMilestonesResponse checkMilestones(@PathVariable Integer coupleId) {
        return milestoneService.checkForCustomer(customerId(), coupleId);
    }

    /** Once per reward (a second claim is 409): voucher for both, couple points or a gift handed over by the shop. */
    @Operation(summary = "Nhận quà cột mốc",
            description = "Mỗi phần thưởng một lần (lần hai → 409). v1: POST /couple-milestone-rewards/{id}/claim")
    @PostMapping("/couple-rewards/{rewardId}/actions/claim")
    public ClaimRewardResponse claim(@PathVariable Integer rewardId) {
        return milestoneService.claim(customerId(), rewardId);
    }
}
