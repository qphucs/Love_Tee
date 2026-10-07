package com.lovetee.couple.service;

import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.couple.dto.request.CreateCoupleRequest;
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
import com.lovetee.voucher.service.VoucherService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

/**
 * Couple profile of a customer. A customer belongs to at most one active couple or owns at most one pending one.
 * The love date is never typed by the customer: it is the day the partner accepts (see CoupleInvitationService).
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
    private final VoucherService voucherService;
    private final CoupleViewAssembler assembler;
    private final NotificationService notificationService;
    private final LoveDayCalculator loveDayCalculator;

    /**
     * GET /me/couples: the active couple (milestones checked first) or the pending one owned by the customer;
     * null when there is none.
     */
    public MyCoupleResponse getMyCouple(Integer customerId) {
        Optional<Couple> active = coupleRepository.findActiveCoupleOfCustomer(customerId);
        if (active.isPresent()) {
            Couple couple = coupleRepository.findForUpdate(active.get().getCoupleId()).orElseThrow();
            milestoneService.checkAndGrant(couple);
            return assembler.myCouple(couple, customerId);
        }
        return currentPending(customerId).map(couple -> assembler.myCouple(couple, customerId)).orElse(null);
    }

    /** POST /couples: a pending couple and an invitation to partnerPhone. */
    public MyCoupleResponse create(Integer customerId, CreateCoupleRequest request) {
        CustomerProfile me = customerProfileRepository.findForUpdate(customerId.longValue())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy hồ sơ khách hàng"));
        if (coupleRepository.findActiveCoupleOfCustomer(customerId).isPresent()) {
            throw new ConflictException("Bạn đã có cặp đôi. Mỗi tài khoản chỉ thuộc một cặp đôi.");
        }
        if (currentPending(customerId).isPresent()) {
            throw new ConflictException("Bạn đang chờ người ấy chấp nhận lời mời. Hãy hủy lời mời cũ trước khi tạo cặp đôi mới.");
        }
        Couple couple = Couple.builder()
                .ownerCustomerId(customerId)
                .coupleName(request.getCoupleName().trim())
                // NOT NULL column: placeholder until the partner accepts (then the real start date is set)
                .anniversaryDate(loveDayCalculator.today())
                .status(CoupleStatus.PENDING.getCode())
                .sharedPoints(0)
                .build();
        invitationService.invite(couple, me, request.getPartnerPhone());
        couple = coupleRepository.save(couple);
        log.info("Customer {} created pending couple {}", customerId, couple.getCoupleId());
        return assembler.myCouple(couple, customerId);
    }

    /** PUT /couples/{coupleId}: members (or the owner of a pending couple) rename it. */
    public MyCoupleResponse rename(Integer customerId, Integer coupleId, UpdateCoupleRequest request) {
        Couple couple = coupleRepository.findForUpdate(coupleId)
                .filter(found -> found.hasMember(customerId))
                .filter(found -> !CoupleStatus.ARCHIVED.is(found.getStatus()))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy cặp đôi"));
        couple.setCoupleName(request.getCoupleName().trim());
        return assembler.myCouple(couple, customerId);
    }

    /**
     * PUT /couples/{coupleId}/leave: the couple is archived, its unused vouchers cancelled and unclaimed rewards
     * expired; the other member is told. Leaving a pending couple cancels the invitation.
     */
    public void leave(Integer customerId, Integer coupleId) {
        Couple couple = coupleRepository.findForUpdate(coupleId)
                .filter(found -> found.hasMember(customerId))
                .filter(found -> !CoupleStatus.ARCHIVED.is(found.getStatus()))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy cặp đôi"));
        if (CoupleStatus.PENDING.is(couple.getStatus())) {
            invitationService.archive(couple);
            return;
        }
        couple.setStatus(CoupleStatus.ARCHIVED.getCode());
        int vouchers = voucherService.cancelAvailableOfCouple(coupleId);
        int rewards = rewardRepository.expireAchievedOfCouple(coupleId);
        log.info("Customer {} left couple {} ({} vouchers cancelled, {} rewards expired)", customerId, coupleId,
                vouchers, rewards);

        Integer otherId = couple.otherMember(customerId);
        if (otherId != null) {
            String leaver = customerProfileRepository.findById(customerId.longValue())
                    .map(CustomerProfile::getFullName).orElse("Người ấy");
            customerProfileRepository.findById(otherId.longValue()).ifPresent(other ->
                    notificationService.notify(other.getAccountId(), NotificationType.SYSTEM,
                            leaver + " đã rời cặp đôi \"" + couple.getCoupleName() + "\"",
                            "Các voucher cặp đôi chưa dùng đã bị hủy.", null, null));
        }
    }

    /** The pending couple owned by the customer, after archiving expired invitations. */
    private Optional<Couple> currentPending(Integer customerId) {
        List<Couple> pending = coupleRepository.findPendingOwnedBy(customerId);
        return pending.stream().filter(couple -> !invitationService.expireIfDue(couple)).findFirst();
    }
}
