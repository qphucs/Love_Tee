package com.lovetee.v2.shop;

import com.lovetee.common.response.ApiVersion;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.couple.dto.request.CreateCoupleRequest;
import com.lovetee.couple.dto.request.UpdateCoupleRequest;
import com.lovetee.couple.dto.response.CheckMilestonesResponse;
import com.lovetee.couple.dto.response.ClaimRewardResponse;
import com.lovetee.couple.dto.response.MyCoupleResponse;
import com.lovetee.couple.dto.response.ReceivedInvitationResponse;
import com.lovetee.couple.service.CoupleInvitationService;
import com.lovetee.couple.service.CoupleService;
import com.lovetee.couple.service.MilestoneService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.util.List;

/** API v2, Love Day: invitations, the couple, its milestones and rewards. Actions are POST .../actions/{name}. */
@RestController
@RequestMapping(ApiVersion.V2)
@RequiredArgsConstructor
public class CoupleV2Controller {

    private final CoupleService coupleService;
    private final CoupleInvitationService invitationService;
    private final MilestoneService milestoneService;
    private final SecurityUtils securityUtils;

    private Integer customerId() {
        return securityUtils.getCurrentCustomerId().intValue();
    }

    /** The active couple, or the invitation the customer sent; 204 when there is none. */
    @GetMapping("/me/couple")
    public ResponseEntity<MyCoupleResponse> myCouple() {
        MyCoupleResponse couple = coupleService.getMyCouple(customerId());
        return couple == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(couple);
    }

    /** Invitations sent to the customer and still open. */
    @GetMapping("/me/couple-invitations")
    public List<ReceivedInvitationResponse> invitations() {
        return invitationService.received(customerId()).invitations();
    }

    /**
     * Invites a partner by phone: 201 with the pending couple. The answer is the same whether the phone has an account
     * or not, so it never tells who uses the shop.
     */
    @PostMapping("/couples")
    public ResponseEntity<MyCoupleResponse> invite(@Valid @RequestBody CreateCoupleRequest request) {
        return ResponseEntity.created(URI.create(ApiVersion.V2 + "/me/couple")).body(invitationService.invite(customerId(), request));
    }

    /** Renames the couple (coupleName). */
    @PatchMapping("/couples/{coupleId}")
    public MyCoupleResponse rename(@PathVariable Integer coupleId, @Valid @RequestBody UpdateCoupleRequest request) {
        return coupleService.rename(customerId(), coupleId, request);
    }

    @PostMapping("/couples/{coupleId}/actions/accept")
    public MyCoupleResponse accept(@PathVariable Integer coupleId) {
        return invitationService.accept(customerId(), coupleId);
    }

    @PostMapping("/couples/{coupleId}/actions/decline")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void decline(@PathVariable Integer coupleId) {
        invitationService.decline(customerId(), coupleId);
    }

    /** The inviter withdraws the pending invitation. */
    @PostMapping("/couples/{coupleId}/actions/cancel")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancel(@PathVariable Integer coupleId) {
        invitationService.cancel(customerId(), coupleId);
    }

    /** The couple is archived (the counter stops, nothing is deleted). */
    @PostMapping("/couples/{coupleId}/actions/leave")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void leave(@PathVariable Integer coupleId) {
        coupleService.leave(customerId(), coupleId);
    }

    /** Grants the milestones the couple has reached and returns the new rewards. */
    @PostMapping("/couples/{coupleId}/actions/check-milestones")
    public CheckMilestonesResponse checkMilestones(@PathVariable Integer coupleId) {
        return milestoneService.checkForCustomer(customerId(), coupleId);
    }

    /** Once per reward (a second claim is 409): voucher for both, couple points or a gift handed over by the shop. */
    @PostMapping("/couple-rewards/{rewardId}/actions/claim")
    public ClaimRewardResponse claim(@PathVariable Integer rewardId) {
        return milestoneService.claim(customerId(), rewardId);
    }
}
