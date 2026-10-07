package com.lovetee.couple.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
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

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.*;

/**
 * Partner invitations. A couple stays pending until the invited customer accepts; then it becomes active and the
 * love-day count starts that day. An invitation lasts 7 days (checked when read, no job). Declined, cancelled or
 * expired invitations archive the pending couple. The inviter never learns whether a phone number has an account.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class CoupleInvitationService {

    public static final int INVITATION_VALID_DAYS = 7;

    private final CoupleRepository coupleRepository;
    private final CustomerProfileRepository customerProfileRepository;
    private final MilestoneService milestoneService;
    private final CoupleViewAssembler assembler;
    private final NotificationService notificationService;
    private final LoveDayCalculator loveDayCalculator;
    private final Clock clock;

    public static LocalDateTime expiresAt(Couple couple) {
        return couple.getInvitedAt() == null ? null : couple.getInvitedAt().plusDays(INVITATION_VALID_DAYS);
    }

    /**
     * Sends (or replaces) the invitation of a pending couple. The invited customer is attached only when the phone
     * belongs to an active customer who is not in an active couple; otherwise the invitation simply never gets an
     * answer. Either way the caller gets the same response.
     */
    void invite(Couple couple, CustomerProfile inviter, String phone) {
        String normalized = phone.trim();
        if (normalized.equals(inviter.getPhone())) {
            throw new BadRequestException("Bạn không thể mời chính mình");
        }
        CustomerProfile invitee = customerProfileRepository.findByPhone(normalized)
                .filter(profile -> "active".equals(profile.getStatus()) && profile.getDeletedAt() == null)
                .filter(profile -> !profile.getCustomerId().equals(inviter.getCustomerId()))
                .filter(profile -> coupleRepository.findActiveCoupleOfCustomer(profile.getCustomerId().intValue()).isEmpty())
                .orElse(null);
        couple.setInvitedPartnerCustomerId(invitee == null ? null : invitee.getCustomerId().intValue());
        couple.setInvitedAt(now());
        if (invitee != null) {
            notificationService.notify(invitee.getAccountId(), NotificationType.SYSTEM, "Bạn có lời mời ghép đôi",
                    inviter.getFullName() + " mời bạn cùng tạo cặp đôi \"" + couple.getCoupleName()
                            + "\" trên LoveTee. Lời mời có hiệu lực " + INVITATION_VALID_DAYS + " ngày.", null, null);
        }
    }

    /** POST /couples/{coupleId}/invitations: invite another phone number while the couple is still pending. */
    public MyCoupleResponse resend(Integer customerId, Integer coupleId, String phone) {
        Couple couple = ownedPending(customerId, coupleId);
        CustomerProfile inviter = customerProfileRepository.findById(customerId.longValue())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy hồ sơ khách hàng"));
        invite(couple, inviter, phone);
        return assembler.myCouple(couple, customerId);
    }

    /** DELETE /couples/{coupleId}/invitations: the owner cancels; the pending couple is archived. */
    public void cancel(Integer customerId, Integer coupleId) {
        Couple couple = coupleRepository.findForUpdate(coupleId)
                .filter(found -> customerId.equals(found.getOwnerCustomerId()))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy cặp đôi"));
        if (!CoupleStatus.PENDING.is(couple.getStatus())) {
            throw new ConflictException("Cặp đôi không còn chờ người ấy chấp nhận");
        }
        archive(couple);
    }

    /** GET /me/couple-invitations: invitations waiting for the customer (expired ones are archived on the way). */
    public List<ReceivedInvitationResponse> received(Integer customerId) {
        List<Couple> waiting = new ArrayList<>();
        for (Couple couple : coupleRepository.findInvitationsFor(customerId)) {
            if (!expireIfDue(couple)) {
                waiting.add(couple);
            }
        }
        Map<Long, CustomerProfile> inviters = assembler.profilesOf(waiting.stream().map(Couple::getOwnerCustomerId).toList());
        return waiting.stream().map(couple -> {
            CustomerProfile inviter = inviters.get(couple.getOwnerCustomerId().longValue());
            return new ReceivedInvitationResponse(couple.getCoupleId(), couple.getCoupleName(),
                    inviter == null ? null : inviter.getFullName(), couple.getInvitedAt(), expiresAt(couple));
        }).toList();
    }

    /**
     * POST /couple-invitations/{coupleId}/accept. Only while the customer is not in an active couple; the customer's
     * own pending invitations are cancelled. If these two people were a couple before, that couple is restored
     * (same love date and rewards) instead of starting again from day 0.
     */
    @Transactional(noRollbackFor = ConflictException.class)
    public MyCoupleResponse accept(Integer customerId, Integer coupleId) {
        Couple pending = invitationFor(customerId, coupleId);
        if (expireIfDue(pending)) {
            throw new ConflictException("Lời mời đã hết hạn");
        }
        CustomerProfile me = customerProfileRepository.findForUpdate(customerId.longValue())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy hồ sơ khách hàng"));
        if (coupleRepository.findActiveCoupleOfCustomer(customerId).isPresent()) {
            throw new ConflictException("Bạn đang ở trong một cặp đôi khác. Hãy rời cặp đôi hiện tại trước khi chấp nhận lời mời.");
        }
        Integer inviterId = pending.getOwnerCustomerId();
        if (coupleRepository.findActiveCoupleOfCustomer(inviterId).isPresent()) {
            archive(pending);
            throw new ConflictException("Lời mời không còn hiệu lực");
        }
        for (Couple mine : coupleRepository.findPendingOwnedBy(customerId)) {
            archive(mine);
        }

        Optional<Couple> previous = coupleRepository.findArchivedPair(inviterId, customerId);
        Couple active;
        if (previous.isPresent()) {
            active = coupleRepository.findForUpdate(previous.get().getCoupleId()).orElseThrow();
            active.setStatus(CoupleStatus.ACTIVE.getCode());
            active.setCoupleName(pending.getCoupleName());
            archive(pending);
        } else {
            active = pending;
            active.setPartnerCustomerId(customerId);
            active.setStatus(CoupleStatus.ACTIVE.getCode());
            active.setAnniversaryDate(loveDayCalculator.today());
            active.setInvitedPartnerCustomerId(null);
        }
        customerProfileRepository.findById(inviterId.longValue()).ifPresent(inviter ->
                notificationService.notify(inviter.getAccountId(), NotificationType.SYSTEM,
                        "Lời mời ghép đôi đã được chấp nhận",
                        me.getFullName() + " đã đồng ý ghép đôi \"" + active.getCoupleName() + "\". "
                                + (previous.isPresent() ? "Cặp đôi cũ của hai bạn đã được khôi phục."
                                : "Bộ đếm ngày yêu bắt đầu từ hôm nay!"), null, null));
        milestoneService.checkAndGrant(active);
        log.info("Customer {} accepted the invitation of couple {} -> couple {}", customerId, coupleId, active.getCoupleId());
        return assembler.myCouple(active, customerId);
    }

    /** POST /couple-invitations/{coupleId}/decline: the pending couple is archived and the inviter told. */
    @Transactional(noRollbackFor = ConflictException.class)
    public void decline(Integer customerId, Integer coupleId) {
        Couple pending = invitationFor(customerId, coupleId);
        if (expireIfDue(pending)) {
            throw new ConflictException("Lời mời đã hết hạn");
        }
        archive(pending);
        customerProfileRepository.findById(pending.getOwnerCustomerId().longValue()).ifPresent(inviter ->
                notificationService.notify(inviter.getAccountId(), NotificationType.SYSTEM,
                        "Lời mời ghép đôi đã bị từ chối",
                        "Người ấy đã từ chối lời mời ghép đôi \"" + pending.getCoupleName() + "\".", null, null));
    }

    /** Archives a pending couple whose invitation is older than 7 days. */
    boolean expireIfDue(Couple couple) {
        if (CoupleStatus.PENDING.is(couple.getStatus()) && couple.getInvitedAt() != null
                && !expiresAt(couple).isAfter(now())) {
            archive(couple);
            return true;
        }
        return false;
    }

    /** Ends a pending couple (declined, cancelled, expired); the invited customer is cleared. */
    void archive(Couple couple) {
        couple.setStatus(CoupleStatus.ARCHIVED.getCode());
        couple.setInvitedPartnerCustomerId(null);
    }

    private Couple ownedPending(Integer customerId, Integer coupleId) {
        Couple couple = coupleRepository.findForUpdate(coupleId)
                .filter(found -> customerId.equals(found.getOwnerCustomerId()))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy cặp đôi"));
        if (!CoupleStatus.PENDING.is(couple.getStatus()) || expireIfDue(couple)) {
            throw new ConflictException("Cặp đôi không còn chờ người ấy chấp nhận");
        }
        return couple;
    }

    private Couple invitationFor(Integer customerId, Integer coupleId) {
        return coupleRepository.findForUpdate(coupleId)
                .filter(found -> CoupleStatus.PENDING.is(found.getStatus()))
                .filter(found -> customerId.equals(found.getInvitedPartnerCustomerId()))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy lời mời"));
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock);
    }
}
