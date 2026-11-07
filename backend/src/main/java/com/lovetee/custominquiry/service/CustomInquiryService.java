package com.lovetee.custominquiry.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ForbiddenException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.FieldErrorResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.custominquiry.config.CustomInquiryProperties;
import com.lovetee.custominquiry.dto.CustomInquiryDtos.*;
import com.lovetee.custominquiry.entity.CustomInquiry;
import com.lovetee.custominquiry.entity.CustomInquiryImage;
import com.lovetee.custominquiry.entity.CustomSample;
import com.lovetee.custominquiry.repository.CustomInquiryRepository;
import com.lovetee.custominquiry.repository.CustomSampleRepository;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.notification.entity.NotificationRefType;
import com.lovetee.notification.entity.NotificationType;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.security.AuthenticatedUser;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Objects;
import java.util.regex.Pattern;

/** Customer side of custom inquiries: the public options, sending an inquiry, own list and detail, own images. */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class CustomInquiryService {

    private static final int MAX_PAGE_SIZE = 50;
    private static final Pattern VN_PHONE = Pattern.compile("^0\\d{9}$");

    private final CustomInquiryRepository inquiryRepository;
    private final CustomSampleRepository sampleRepository;
    private final CustomerProfileRepository customerProfileRepository;
    private final InquiryImageStorage imageStorage;
    private final NotificationService notificationService;
    private final CustomInquiryProperties properties;
    private final Clock clock;

    @Transactional(readOnly = true)
    public OptionsView getOptions() {
        return new OptionsView(properties.maxImages(), properties.maxImageMb(), properties.maxPendingPerCustomer(),
                properties.hotline(), sampleRepository.findByIsActiveTrueOrderByDisplayOrderAscSampleIdAsc().stream()
                .map(CustomInquiryMapper::toSample).toList());
    }

    public CreatedView create(AuthenticatedUser user, InquiryRequest request, List<MultipartFile> files) {
        Long customerId = requireCustomerId(user);
        // Lock the customer row: two simultaneous submissions cannot both pass the limit or the same-form check.
        customerProfileRepository.findForUpdate(customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy hồ sơ khách hàng"));

        String clientToken = trimToNull(request.getClientToken());
        if (clientToken != null) {
            // "Gửi" pressed twice (or the answer was lost and the form sent again): the inquiry already exists.
            var existing = inquiryRepository.findByCustomerIdAndClientToken(customerId, clientToken);
            if (existing.isPresent()) {
                return toCreated(existing.get());
            }
        }

        long pending = inquiryRepository.countByCustomerIdAndStatus(customerId, CustomInquiry.PENDING);
        if (pending >= properties.maxPendingPerCustomer()) {
            throw new ConflictException("Bạn đang có " + pending + " yêu cầu chờ xác nhận (tối đa "
                    + properties.maxPendingPerCustomer() + "). Vui lòng chờ shop liên hệ hoặc gọi hotline "
                    + properties.hotlineDisplay() + ".");
        }

        List<MultipartFile> images = files == null ? List.of() : files.stream().filter(file -> file != null && !file.isEmpty()).toList();
        if (images.size() > properties.maxImages()) {
            throw new BadRequestException("Tối đa " + properties.maxImages() + " ảnh cho mỗi yêu cầu",
                    List.of(new FieldErrorResponse("images", "Tối đa " + properties.maxImages() + " ảnh")));
        }

        String contactPhone = normalizePhone(request.getContactPhone());
        String zaloInput = trimToNull(request.getZaloPhone());
        String zaloPhone = zaloInput == null ? contactPhone : normalizePhone(zaloInput);
        validatePhones(contactPhone, zaloInput == null ? null : zaloPhone);

        boolean group = "group".equals(request.getQuantityType());
        if (group && request.getGroupSize() == null) {
            throw new BadRequestException("Vui lòng nhập số áo của nhóm",
                    List.of(new FieldErrorResponse("groupSize", "Vui lòng nhập số áo của nhóm")));
        }

        CustomSample sample = null;
        if (request.getSampleId() != null) {
            sample = sampleRepository.findById(request.getSampleId())
                    .filter(found -> Boolean.TRUE.equals(found.getIsActive()))
                    .orElseThrow(() -> new BadRequestException("Mẫu tham khảo không còn hiển thị, vui lòng chọn mẫu khác",
                            List.of(new FieldErrorResponse("sampleId", "Mẫu tham khảo không còn hiển thị"))));
        }

        LocalDateTime now = now();
        CustomInquiry inquiry = CustomInquiry.builder()
                .customerId(customerId)
                .status(CustomInquiry.PENDING)
                .quantityType(request.getQuantityType())
                .groupSize(group ? request.getGroupSize() : null)
                .sizes(trimToNull(request.getSizes()))
                .shirtColor(trimToNull(request.getShirtColor()))
                .customStyle(trimToNull(request.getCustomStyle()))
                .neededBy(request.getNeededBy())
                .description(request.getDescription().trim())
                .note(trimToNull(request.getNote()))
                .contactName(request.getContactName().trim())
                .contactPhone(contactPhone)
                .zaloPhone(zaloPhone)
                .sampleId(sample != null ? sample.getSampleId() : null)
                .sampleTitle(sample != null ? sample.getTitle() : null)
                .sampleImageUrl(sample != null ? sample.getImageUrl() : null)
                .clientToken(clientToken)
                .createdAt(now)
                .updatedAt(now)
                .build();
        for (int index = 0; index < images.size(); index++) {
            InquiryImageStorage.StoredImage stored = imageStorage.store(images.get(index), index + 1);
            inquiry.addImage(CustomInquiryImage.builder()
                    .storageKey(stored.storageKey())
                    .contentType(stored.contentType())
                    .fileSize(stored.size())
                    .displayOrder(index + 1)
                    .build());
        }
        // flushed now so the computed code (@Generated) is read back for the notification
        CustomInquiry saved = inquiryRepository.saveAndFlush(inquiry);

        notificationService.notifyStaff(NotificationType.CUSTOM_INQUIRY_SUBMITTED,
                "Yêu cầu custom mới " + saved.getInquiryCode(),
                saved.getContactName() + " · " + saved.getContactPhone() + " · " + images.size() + " ảnh",
                NotificationRefType.CUSTOM_INQUIRY, saved.getInquiryId().longValue());
        log.info("Custom inquiry {} sent by customer {} with {} image(s)", saved.getInquiryCode(), customerId, images.size());
        return toCreated(saved);
    }

    @Transactional(readOnly = true)
    public PageResponse<InquirySummary> getMine(AuthenticatedUser user, int page, int size) {
        Long customerId = requireCustomerId(user);
        Page<CustomInquiry> result = inquiryRepository.findByCustomerId(customerId, PageRequest.of(Math.max(page, 0),
                Math.min(Math.max(size, 1), MAX_PAGE_SIZE), Sort.by(Sort.Direction.DESC, "createdAt", "inquiryId")));
        LocalDateTime now = now();
        return PageResponse.<InquirySummary>builder()
                .items(result.getContent().stream().map(inquiry -> CustomInquiryMapper.toSummary(inquiry, now)).toList())
                .page(result.getNumber()).size(result.getSize())
                .totalItems(result.getTotalElements()).totalPages(result.getTotalPages())
                .build();
    }

    /** Own inquiry only; someone else's is reported exactly like a missing one. */
    @Transactional(readOnly = true)
    public InquiryDetail getMine(AuthenticatedUser user, Integer inquiryId) {
        // the customer is not told who processed it: only that the shop did
        return CustomInquiryMapper.toDetail(findOwn(user, inquiryId), null, now());
    }

    @Transactional(readOnly = true)
    public ImageFile getMyImage(AuthenticatedUser user, Integer inquiryId, Integer imageId) {
        return imageOf(findOwn(user, inquiryId), imageId, imageStorage);
    }

    /** A stored image and its content type, streamed by the controllers. */
    public record ImageFile(org.springframework.core.io.Resource resource, String contentType) {
    }

    static ImageFile imageOf(CustomInquiry inquiry, Integer imageId, InquiryImageStorage storage) {
        CustomInquiryImage image = inquiry.getImages().stream()
                .filter(candidate -> Objects.equals(candidate.getImageId(), imageId))
                .findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy ảnh"));
        return new ImageFile(storage.open(image.getStorageKey()), image.getContentType());
    }

    private CustomInquiry findOwn(AuthenticatedUser user, Integer inquiryId) {
        return inquiryRepository.findByInquiryIdAndCustomerId(inquiryId, requireCustomerId(user))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy yêu cầu custom"));
    }

    private static CreatedView toCreated(CustomInquiry inquiry) {
        return new CreatedView(inquiry.getInquiryId(), inquiry.getInquiryCode(), inquiry.getStatus());
    }

    /** "+84 912.345.678" -> "0912345678". */
    static String normalizePhone(String value) {
        if (value == null) {
            return null;
        }
        String digits = value.replaceAll("[\\s.\\-()]", "");
        if (digits.startsWith("+84")) {
            digits = "0" + digits.substring(3);
        } else if (digits.startsWith("84") && digits.length() == 11) {
            digits = "0" + digits.substring(2);
        }
        return digits;
    }

    private static void validatePhones(String contactPhone, String zaloPhone) {
        List<FieldErrorResponse> errors = new java.util.ArrayList<>();
        if (contactPhone == null || !VN_PHONE.matcher(contactPhone).matches()) {
            errors.add(new FieldErrorResponse("contactPhone", "Số điện thoại gồm 10 số, bắt đầu bằng 0"));
        }
        if (zaloPhone != null && !VN_PHONE.matcher(zaloPhone).matches()) {
            errors.add(new FieldErrorResponse("zaloPhone", "Số Zalo gồm 10 số, bắt đầu bằng 0"));
        }
        if (!errors.isEmpty()) {
            throw new BadRequestException(errors.get(0).message(), errors);
        }
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
    }

    private static Long requireCustomerId(AuthenticatedUser user) {
        if (user.customerId() == null) {
            throw new ForbiddenException("Chức năng này chỉ dành cho tài khoản khách hàng");
        }
        return user.customerId();
    }

    private static String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
