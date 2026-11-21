package com.lovetee.custominquiry.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.storage.LocalStorageService;
import com.lovetee.custominquiry.dto.CustomInquiryDtos.SampleRequest;
import com.lovetee.custominquiry.dto.CustomInquiryDtos.SampleView;
import com.lovetee.custominquiry.entity.CustomSample;
import com.lovetee.custominquiry.repository.CustomSampleRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;

/** "Mẫu khách đã làm" (admin): add, edit, show / hide. Samples are never deleted (inquiries keep a snapshot anyway). */
@Service
@RequiredArgsConstructor
@Transactional
public class CustomSampleService {

    private final CustomSampleRepository sampleRepository;
    private final Clock clock;

    @Transactional(readOnly = true)
    public List<SampleView> getAll() {
        return sampleRepository.findAllByOrderByDisplayOrderAscSampleIdAsc().stream().map(CustomInquiryMapper::toSample).toList();
    }

    public SampleView create(SampleRequest request) {
        LocalDateTime now = now();
        CustomSample sample = CustomSample.builder().createdAt(now).build();
        apply(sample, request, now);
        return CustomInquiryMapper.toSample(sampleRepository.save(sample));
    }

    public SampleView update(Integer sampleId, SampleRequest request) {
        CustomSample sample = sampleRepository.findById(sampleId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy mẫu"));
        apply(sample, request, now());
        return CustomInquiryMapper.toSample(sampleRepository.save(sample));
    }

    private static void apply(CustomSample sample, SampleRequest request, LocalDateTime now) {
        String imageUrl = request.getImageUrl().trim();
        // an image uploaded through /admin/uploads/images (folder custom-samples) or an https link
        if (!imageUrl.startsWith(LocalStorageService.PUBLIC_PREFIX + "custom-samples/") && !imageUrl.startsWith("https://")) {
            throw new BadRequestException("Ảnh mẫu không hợp lệ, vui lòng tải ảnh lên lại");
        }
        sample.setTitle(request.getTitle().trim());
        sample.setImageUrl(imageUrl);
        sample.setDisplayOrder(request.getDisplayOrder());
        sample.setIsActive(request.getIsActive());
        sample.setUpdatedAt(now);
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
    }
}
