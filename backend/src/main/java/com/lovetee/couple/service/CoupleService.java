package com.lovetee.couple.service;

import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.couple.dto.request.UpdateCoupleRequest;
import com.lovetee.couple.dto.response.MyCoupleResponse;
import com.lovetee.couple.entity.Couple;
import com.lovetee.couple.entity.CoupleStatus;
import com.lovetee.couple.repository.CoupleMilestoneRewardRepository;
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
import java.util.Optional;

/**
 * The couple of a customer: read (milestones checked first), rename, leave (rule B7).
 * paired_at is never changed by any API; pairing again, even with the same person, starts a new couple from 0.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class CoupleService {

    private final CoupleRepository coupleRepository;
    private final CustomerProfileRepository customerProfileRepository;
    private final CoupleMilestoneRewardRepository rewardRepository;
    private final CoupleInvitationService invitationService;
    private final MilestoneService milestoneService;
    private final CoupleViewAssembler assembler;
    private final NotificationService notificationService;
    private final LoveDayCalculator loveDayCalculator;

    /** GET /me/couple: the active couple (milestones granted first) or the invitation the customer sent; else null. */
    public MyCoupleResponse getMyCouple(Integer customerId) {
        invitationService.expireDue(loveDayCalculator.now());
        Optional<Couple> active = coupleRepository.findActiveCoupleOfCustomer(customerId);
        if (active.isPresent()) {
            Couple couple = coupleRepository.findForUpdate(active.get().getCoupleId()).orElseThrow();
            milestoneService.checkAndGrant(couple);
            return assembler.myCouple(couple, customerId);
        }
        List<Couple> pending = coupleRepository.findPendingOwnedBy(customerId);
        return pending.isEmpty() ? null : assembler.myCouple(pending.get(0), customerId);
    }

    /** PUT /couples/{id}/name: either member of an active couple, or the owner of a pending invitation. */
    public MyCoupleResponse rename(Integer customerId, Integer coupleId, UpdateCoupleRequest request) {
        Couple couple = coupleRepository.findForUpdate(coupleId)
                .filter(found -> found.hasMember(customerId))
                .filter(found -> CoupleStatus.ACTIVE.is(found.getStatus()) || CoupleStatus.PENDING.is(found.getStatus()))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy cặp đôi"));
        couple.setCoupleName(request.getCoupleName().trim());
        return assembler.myCouple(couple, customerId);
    }

    /**
     * POST /couples/{id}/leave: the couple is archived (ended_at = now, the counter stops), unclaimed rewards expire
     * and the other member is told. Vouchers already claimed stay with the member who claimed them.
     */
    public void leave(Integer customerId, Integer coupleId) {
        Couple couple = coupleRepository.findForUpdate(coupleId)
                .filter(found -> found.hasMember(customerId))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy cặp đôi"));
        if (!CoupleStatus.ACTIVE.is(couple.getStatus())) {
            throw new ConflictException(CoupleStatus.PENDING.is(couple.getStatus())
                    ? "Lời mời chưa được chấp nhận, hãy dùng Hủy lời mời" : "Cặp đôi đã kết thúc");
        }
        LocalDateTime now = loveDayCalculator.now();
        couple.setStatus(CoupleStatus.ARCHIVED.getCode());
        couple.setEndedAt(now);
        int expired = rewardRepository.expireAchievedOfCouple(coupleId);
        log.info("Customer {} left couple {} ({} unclaimed rewards expired)", customerId, coupleId, expired);

        Integer otherId = couple.otherMember(customerId);
        if (otherId != null) {
            String leaver = customerProfileRepository.findById(customerId.longValue())
                    .map(CustomerProfile::getFullName).orElse("Người ấy");
            customerProfileRepository.findById(otherId.longValue()).ifPresent(other ->
                    notificationService.notify(other.getAccountId(), NotificationType.SYSTEM,
                            leaver + " đã rời cặp đôi \"" + couple.getCoupleName() + "\"",
                            "Bộ đếm ngày yêu đã dừng. Quà cột mốc chưa nhận đã hết hiệu lực.", null, null));
        }
    }
}
