package com.lovetee.couple.service;

import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.couple.dto.response.CoupleInvitationsResponse;
import com.lovetee.couple.dto.response.CoupleSummaryResponse;
import com.lovetee.couple.dto.response.MyCoupleResponse;
import com.lovetee.couple.entity.CoupleStatus;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.myaccount.service.LoveIdService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** "Hồ sơ couple": the couple, the invitations and the customer's own ID LoveTee, with the state of the page. */
@Service
@RequiredArgsConstructor
@Transactional
public class CoupleSummaryService {

    private final CoupleService coupleService;
    private final CoupleInvitationService invitationService;
    private final CustomerProfileRepository customerProfileRepository;
    private final LoveIdService loveIdService;

    public CoupleSummaryResponse summary(Integer customerId) {
        CustomerProfile me = customerProfileRepository.findById(customerId.longValue())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy hồ sơ khách hàng"));
        MyCoupleResponse couple = coupleService.getMyCouple(customerId);
        CoupleInvitationsResponse received = invitationService.received(customerId);
        String state;
        if (couple != null && CoupleStatus.ACTIVE.is(couple.status())) {
            state = CoupleSummaryResponse.ACTIVE;
        } else if (couple != null) {
            state = CoupleSummaryResponse.INVITED;
        } else if (!received.invitations().isEmpty()) {
            state = CoupleSummaryResponse.RECEIVED;
        } else {
            state = CoupleSummaryResponse.SINGLE;
        }
        return new CoupleSummaryResponse(state, me.getLoveId(), loveIdService.changesLeftToday(customerId.longValue()),
                couple, received.invitations(), received.serverNow());
    }
}
