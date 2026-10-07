package com.lovetee.custom.service;

import com.lovetee.custom.entity.CustomRequestStatus;
import com.lovetee.custom.repository.CustomRequestRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Expires one approved request in its own transaction, so one failure does not stop the whole run. */
@Service
@RequiredArgsConstructor
public class CustomRequestExpiryService {

    private final CustomRequestRepository customRequestRepository;
    private final CustomRequestWorkflow workflow;

    /** @return true when the request was expired (it is re-checked on the locked row). */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public boolean expireIfDue(Long customRequestId) {
        return customRequestRepository.findForUpdate(customRequestId)
                .filter(request -> CustomRequestStatusPolicy.canExpire(workflow.contextOf(request)))
                .map(request -> {
                    workflow.record(request, CustomRequestStatus.APPROVED, CustomRequestStatus.EXPIRED, null,
                            "Báo giá hết hạn, khách chưa đặt hàng");
                    return true;
                })
                .orElse(false);
    }
}
