package com.lovetee.couple.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.storage.ImageFileInspector;
import com.lovetee.common.storage.StorageService;
import com.lovetee.couple.entity.Couple;
import com.lovetee.couple.entity.CoupleStatus;
import com.lovetee.couple.repository.CoupleMilestoneRewardRepository;
import com.lovetee.couple.repository.CoupleRepository;
import com.lovetee.couple.dto.response.MyCoupleResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDate;
import java.util.Objects;

/** Updates the date and image shown on a couple's Love Day profile. */
@Service
@RequiredArgsConstructor
@Transactional
public class CoupleProfileService {

    private static final long PHOTO_MAX_BYTES = 5L * 1024 * 1024;
    private static final int PHOTO_MIN_PIXELS = 200;

    private final CoupleRepository coupleRepository;
    private final CoupleMilestoneRewardRepository rewardRepository;
    private final StorageService storageService;
    private final CoupleService coupleService;

    public MyCoupleResponse updateAnniversaryDate(Integer customerId, Integer coupleId, LocalDate anniversaryDate) {
        Couple couple = activeCoupleForMember(customerId, coupleId);
        if (!Objects.equals(couple.getAnniversaryDate(), anniversaryDate)
                && rewardRepository.existsByCoupleId(coupleId)) {
            throw new ConflictException("Không thể đổi ngày bắt đầu yêu sau khi cặp đôi đã đạt cột mốc có quà");
        }
        couple.setAnniversaryDate(anniversaryDate);
        return coupleService.getMyCouple(customerId);
    }

    public String uploadPhoto(Integer customerId, Integer coupleId, MultipartFile file) throws IOException {
        Couple couple = coupleForMember(customerId, coupleId);
        if (file == null || file.isEmpty()) {
            throw new BadRequestException("Vui lòng chọn ảnh cặp đôi");
        }
        ImageFileInspector.InspectedImage image;
        try {
            image = ImageFileInspector.inspectDesignImage(file.getOriginalFilename(), file.getContentType(),
                    file.getBytes(), PHOTO_MAX_BYTES, PHOTO_MIN_PIXELS);
        } catch (ImageFileInspector.InvalidImageException e) {
            throw new BadRequestException(e.getMessage());
        }
        String url = storageService.store(image.content(), "couples", image.format().getExtension());
        String previous = couple.getCouplePhotoUrl();
        couple.setCouplePhotoUrl(url);
        afterCommitDelete(previous);
        return url;
    }

    public void deletePhoto(Integer customerId, Integer coupleId) {
        Couple couple = coupleForMember(customerId, coupleId);
        String previous = couple.getCouplePhotoUrl();
        couple.setCouplePhotoUrl(null);
        afterCommitDelete(previous);
    }

    private Couple activeCoupleForMember(Integer customerId, Integer coupleId) {
        Couple couple = coupleForMember(customerId, coupleId);
        if (!CoupleStatus.ACTIVE.is(couple.getStatus())) {
            throw new ConflictException("Chỉ chỉnh sửa hồ sơ sau khi người ấy chấp nhận lời mời");
        }
        return couple;
    }

    private Couple coupleForMember(Integer customerId, Integer coupleId) {
        return coupleRepository.findForUpdate(coupleId)
                .filter(couple -> couple.hasMember(customerId))
                .filter(couple -> CoupleStatus.ACTIVE.is(couple.getStatus())
                        || (CoupleStatus.PENDING.is(couple.getStatus()) && customerId.equals(couple.getOwnerCustomerId())))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy hồ sơ cặp đôi"));
    }

    private void afterCommitDelete(String url) {
        if (url == null || !url.startsWith("/uploads/couples/")) {
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                storageService.delete(url);
            }
        });
    }
}
