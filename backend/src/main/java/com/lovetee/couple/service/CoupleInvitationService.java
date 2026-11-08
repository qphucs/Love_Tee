package com.lovetee.couple.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.FieldErrorResponse;
import com.lovetee.common.util.Masking;
import com.lovetee.couple.dto.request.CreateCoupleRequest;
import com.lovetee.couple.dto.response.CoupleInvitationsResponse;
import com.lovetee.couple.dto.response.CoupleLookupResponse;
import com.lovetee.myaccount.service.LoveIdGenerator;
import com.lovetee.couple.dto.response.MyCoupleResponse;
import com.lovetee.couple.dto.response.ReceivedInvitationResponse;
import com.lovetee.couple.entity.Couple;
import com.lovetee.couple.entity.CoupleStatus;
import com.lovetee.couple.repository.CoupleRepository;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.notification.entity.NotificationType;
import com.lovetee.notification.service.NotificationService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Couple invitations by ID LoveTee (rule B2). The customer looks the ID up first (masked name, at most 20 lookups and
 * invitations per hour), then invites. A pending couple is the invitation: it lasts 7 days, the owner may cancel it,
 * the invited customer accepts (the couple becomes active, paired_at = now) or declines. Nobody learns whether the
 * invited person is already in a couple: the invitation is simply not shown to them while they are.
 * A customer is in at most one active couple and has at most one invitation out (rule B1, checked under row locks).
 * Old invitations by phone (couples.invited_phone) are kept as they are.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class CoupleInvitationService {

    public static final int INVITATION_VALID_DAYS = 7;
    public static final String SENT_MESSAGE = "Đã gửi lời mời ghép đôi";
    static final String NOT_FOUND = "Không tìm thấy ID LoveTee này. Kiểm tra lại ID người ấy gửi cho bạn.";

    private final CoupleRepository coupleRepository;
    private final CustomerProfileRepository customerProfileRepository;
    private final CoupleViewAssembler assembler;
    private final NotificationService notificationService;
    private final LoveDayCalculator loveDayCalculator;
    private final CoupleLookupLimiter lookupLimiter;

    /** GET /couples/lookup: the masked name behind an ID LoveTee (404 unknown, 400 own ID, 429 after 20 an hour). */
    @Transactional(readOnly = true)
    public CoupleLookupResponse lookup(Integer customerId, String loveId) {
        int left = lookupLimiter.acquire(customerId.longValue());
        CustomerProfile found = inviteeOf(customerId, loveId);
        return new CoupleLookupResponse(found.getLoveId(), Masking.personName(found.getFullName()), found.getAvatarUrl(), left);
    }

    /**
     * POST /couples by ID LoveTee. Counts in the same 20-per-hour limit as the lookups. The invitation is attached to
     * the invited customer even when they are in a couple (they do not see it nor get a notification meanwhile).
     */
    public MyCoupleResponse invite(Integer customerId, CreateCoupleRequest request) {
        lookupLimiter.acquire(customerId.longValue());
        CustomerProfile me = customerProfileRepository.findForUpdate(customerId.longValue())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy hồ sơ khách hàng"));
        LocalDateTime now = loveDayCalculator.now();
        expireDue(now);
        if (coupleRepository.findActiveCoupleOfCustomer(customerId).isPresent()) {
            throw new ConflictException("Bạn đang ở trong một cặp đôi. Mỗi tài khoản chỉ thuộc một cặp đôi.");
        }
        if (!coupleRepository.findPendingOwnedBy(customerId).isEmpty()) {
            throw new ConflictException("Bạn đang có một lời mời chờ trả lời. Hãy hủy lời mời đó trước khi mời người khác.");
        }

        CustomerProfile invitee = inviteeOf(customerId, request.getLoveId());
        boolean inviteeFree = coupleRepository.findActiveCoupleOfCustomer(invitee.getCustomerId().intValue()).isEmpty();
        Couple couple = coupleRepository.save(Couple.builder()
                .ownerCustomerId(customerId)
                .coupleName(request.getCoupleName().trim())
                // The selected relationship date is separate from paired_at, which records when the invite is accepted.
                .anniversaryDate(request.getAnniversaryDate())
                .status(CoupleStatus.PENDING.getCode())
                .sharedPoints(0)
                .createdAt(now)
                .invitedCustomerId(invitee.getCustomerId().intValue())
                .inviteExpiresAt(now.plusDays(INVITATION_VALID_DAYS))
                .build());
        if (inviteeFree) {
            notificationService.notify(invitee.getAccountId(), NotificationType.SYSTEM, "Bạn có lời mời ghép đôi",
                    me.getFullName() + " mời bạn cùng tạo cặp đôi \"" + couple.getCoupleName()
                            + "\" trên LoveTee. Lời mời có hiệu lực " + INVITATION_VALID_DAYS + " ngày.", null, null);
        }
        log.info("Customer {} invited customer {} by ID LoveTee (couple {})", customerId, invitee.getCustomerId(), couple.getCoupleId());
        return assembler.myCouple(couple, customerId);
    }

    /** The active online customer behind an ID LoveTee, never the inviter. */
    private CustomerProfile inviteeOf(Integer customerId, String typed) {
        String loveId = LoveIdGenerator.normalize(typed);
        if (!LoveIdGenerator.isValid(loveId)) {
            throw new BadRequestException("ID LoveTee có dạng LT- và 6 ký tự, ví dụ LT-7KQ2MX",
                    List.of(new FieldErrorResponse("loveId", "ID LoveTee có dạng LT- và 6 ký tự, ví dụ LT-7KQ2MX")));
        }
        CustomerProfile found = customerProfileRepository.findByLoveId(loveId)
                .filter(profile -> "active".equals(profile.getStatus()) && profile.getDeletedAt() == null
                        && profile.getAccountId() != null)
                .orElseThrow(() -> new ResourceNotFoundException(NOT_FOUND));
        if (found.getCustomerId().equals(customerId.longValue())) {
            throw new BadRequestException("Đây là ID LoveTee của chính bạn. Hãy nhập ID của người ấy.",
                    List.of(new FieldErrorResponse("loveId", "Đây là ID LoveTee của chính bạn")));
        }
        return found;
    }

    /** POST /couples/{id}/cancel: the owner withdraws a pending invitation. */
    public void cancel(Integer customerId, Integer coupleId) {
        Couple couple = coupleRepository.findForUpdate(coupleId)
                .filter(found -> customerId.equals(found.getOwnerCustomerId()))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy lời mời"));
        if (!CoupleStatus.PENDING.is(couple.getStatus())) {
            throw new ConflictException("Lời mời không còn chờ trả lời");
        }
        couple.setStatus(CoupleStatus.CANCELLED.getCode());
    }

    /**
     * GET /me/couple-invitations: invitations waiting for the customer. A customer already in an active couple sees
     * none (rule B2).
     */
    public CoupleInvitationsResponse received(Integer customerId) {
        LocalDateTime now = loveDayCalculator.now();
        expireDue(now);
        if (coupleRepository.findActiveCoupleOfCustomer(customerId).isPresent()) {
            return new CoupleInvitationsResponse(List.of(), now);
        }
        List<Couple> waiting = coupleRepository.findInvitationsFor(customerId);
        Map<Long, CustomerProfile> inviters = assembler.profilesOf(waiting.stream().map(Couple::getOwnerCustomerId).toList());
        List<ReceivedInvitationResponse> items = waiting.stream().map(couple -> {
            CustomerProfile inviter = inviters.get(couple.getOwnerCustomerId().longValue());
            return new ReceivedInvitationResponse(couple.getCoupleId(), couple.getCoupleName(),
                    inviter == null ? null : inviter.getFullName(), couple.getAnniversaryDate(), couple.getCreatedAt(),
                    couple.getInviteExpiresAt());
        }).toList();
        return new CoupleInvitationsResponse(items, now);
    }

    /**
     * POST /couples/{id}/accept by the invited customer: the couple becomes active, paired_at = now (to the second),
     * every other pending invitation sent by or to either person is cancelled and the inviter is told.
     */
    @Transactional(noRollbackFor = ConflictException.class)
    public MyCoupleResponse accept(Integer customerId, Integer coupleId) {
        LocalDateTime now = loveDayCalculator.now();
        Couple couple = invitationFor(customerId, coupleId);
        if (!couple.getInviteExpiresAt().isAfter(now)) {
            couple.setStatus(CoupleStatus.EXPIRED.getCode());
            throw new ConflictException("Lời mời đã hết hạn");
        }
        Integer inviterId = couple.getOwnerCustomerId();
        // both customers locked (lowest id first) so neither can join another couple meanwhile (rule B1)
        customerProfileRepository.findForUpdate((long) Math.min(customerId, inviterId));
        customerProfileRepository.findForUpdate((long) Math.max(customerId, inviterId));
        CustomerProfile me = customerProfileRepository.findById(customerId.longValue())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy hồ sơ khách hàng"));
        if (coupleRepository.findActiveCoupleOfCustomer(customerId).isPresent()) {
            throw new ConflictException("Bạn đang ở trong một cặp đôi khác. Hãy rời cặp đôi hiện tại trước khi chấp nhận lời mời.");
        }
        if (coupleRepository.findActiveCoupleOfCustomer(inviterId).isPresent()) {
            couple.setStatus(CoupleStatus.CANCELLED.getCode());
            throw new ConflictException("Lời mời không còn hiệu lực");
        }

        couple.setStatus(CoupleStatus.ACTIVE.getCode());
        couple.setPartnerCustomerId(customerId);
        couple.setPairedAt(now);
        for (Couple other : coupleRepository.findPendingInvolving(Set.of(customerId, inviterId))) {
            if (!other.getCoupleId().equals(couple.getCoupleId())) {
                other.setStatus(CoupleStatus.CANCELLED.getCode());
            }
        }
        customerProfileRepository.findById(inviterId.longValue()).ifPresent(inviter ->
                notificationService.notify(inviter.getAccountId(), NotificationType.SYSTEM,
                        "Lời mời ghép đôi đã được chấp nhận",
                        me.getFullName() + " đã đồng ý ghép đôi \"" + couple.getCoupleName()
                                + "\". Bộ đếm ngày yêu bắt đầu từ bây giờ! Hai bạn có thể cập nhật hồ sơ cặp đôi trong Love Day.", null, null));
        log.info("Customer {} accepted couple invitation {}", customerId, coupleId);
        return assembler.myCouple(couple, customerId);
    }

    /** POST /couples/{id}/decline by the invited customer: the invitation is declined and the inviter told. */
    @Transactional(noRollbackFor = ConflictException.class)
    public void decline(Integer customerId, Integer coupleId) {
        LocalDateTime now = loveDayCalculator.now();
        Couple couple = invitationFor(customerId, coupleId);
        if (!couple.getInviteExpiresAt().isAfter(now)) {
            couple.setStatus(CoupleStatus.EXPIRED.getCode());
            throw new ConflictException("Lời mời đã hết hạn");
        }
        couple.setStatus(CoupleStatus.DECLINED.getCode());
        customerProfileRepository.findById(couple.getOwnerCustomerId().longValue()).ifPresent(inviter ->
                notificationService.notify(inviter.getAccountId(), NotificationType.SYSTEM,
                        "Lời mời ghép đôi đã bị từ chối",
                        "Người ấy đã từ chối lời mời ghép đôi \"" + couple.getCoupleName() + "\".", null, null));
    }

    /** Pending invitations past invite_expires_at become expired (every minute and before reading invitations). */
    public int expireDue(LocalDateTime now) {
        return coupleRepository.expirePendingInvitations(now);
    }

    private Couple invitationFor(Integer customerId, Integer coupleId) {
        return coupleRepository.findForUpdate(coupleId)
                .filter(found -> CoupleStatus.PENDING.is(found.getStatus()))
                .filter(found -> customerId.equals(found.getInvitedCustomerId()))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy lời mời"));
    }
}
