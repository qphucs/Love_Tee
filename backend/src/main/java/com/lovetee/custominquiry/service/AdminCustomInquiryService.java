package com.lovetee.custominquiry.service;

import com.lovetee.account.service.AccountDirectory;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.search.DateRanges;
import com.lovetee.common.search.KeywordSearch;
import com.lovetee.custominquiry.config.CustomInquiryProperties;
import com.lovetee.custominquiry.dto.CustomInquiryDtos.*;
import com.lovetee.custominquiry.entity.CustomInquiry;
import com.lovetee.custominquiry.repository.CustomInquiryRepository;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.notification.entity.NotificationRefType;
import com.lovetee.notification.entity.NotificationType;
import com.lovetee.notification.service.NotificationService;
import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;

/**
 * Admin side of custom inquiries: two tabs (new / processed), statistics, accept or cancel with a reason.
 * Both decisions notify the customer; afterwards the shop works with the customer outside the website.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class AdminCustomInquiryService {

    private static final int MAX_PAGE_SIZE = 50;

    /** pending = "Yêu cầu mới"; processed = accepted + cancelled ("Đã xử lý"). */
    public enum Tab { PENDING, PROCESSED }

    private final CustomInquiryRepository inquiryRepository;
    private final CustomerProfileRepository customerProfileRepository;
    private final InquiryImageStorage imageStorage;
    private final NotificationService notificationService;
    private final AccountDirectory accountDirectory;
    private final CustomInquiryProperties properties;
    private final Clock clock;

    /**
     * New inquiries oldest first (the longest waiting on top); processed ones by processing time, newest first.
     *
     * @param status processed tab only: accepted | cancelled, null = both
     * @param fromDate / toDate the request was sent (created) in that date range
     */
    @Transactional(readOnly = true)
    public PageResponse<InquirySummary> search(Tab tab, String status, String keyword, LocalDate fromDate, LocalDate toDate,
                                               int page, int size) {
        Tab currentTab = tab == null ? Tab.PENDING : tab;
        if (status != null && !status.isBlank() && !List.of(CustomInquiry.ACCEPTED, CustomInquiry.CANCELLED).contains(status)) {
            throw new BadRequestException("Trạng thái không hợp lệ: " + status);
        }
        DateRanges.requireOrdered(fromDate, toDate);
        Sort sort = currentTab == Tab.PENDING
                ? Sort.by(Sort.Direction.ASC, "createdAt", "inquiryId")
                : Sort.by(Sort.Direction.DESC, "processedAt", "inquiryId");
        Page<CustomInquiry> result = inquiryRepository.findAll(matching(currentTab, status, keyword, fromDate, toDate),
                PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE), sort));
        LocalDateTime now = now();
        return PageResponse.<InquirySummary>builder()
                .items(result.getContent().stream().map(inquiry -> CustomInquiryMapper.toSummary(inquiry, now)).toList())
                .page(result.getNumber()).size(result.getSize())
                .totalItems(result.getTotalElements()).totalPages(result.getTotalPages())
                .build();
    }

    @Transactional(readOnly = true)
    public StatsView getStats() {
        LocalDateTime now = now();
        return new StatsView(
                inquiryRepository.countByCreatedAtGreaterThanEqual(now.toLocalDate().atStartOfDay()),
                inquiryRepository.countByStatusAndCreatedAtBefore(CustomInquiry.PENDING,
                        now.minusHours(CustomInquiryMapper.OVERDUE_HOURS)),
                inquiryRepository.countByStatus(CustomInquiry.PENDING),
                inquiryRepository.countByStatus(CustomInquiry.ACCEPTED),
                inquiryRepository.countByStatus(CustomInquiry.CANCELLED));
    }

    @Transactional(readOnly = true)
    public InquiryDetail getDetail(Integer inquiryId) {
        return toDetail(find(inquiryId));
    }

    @Transactional(readOnly = true)
    public CustomInquiryService.ImageFile getImage(Integer inquiryId, Integer imageId) {
        return CustomInquiryService.imageOf(find(inquiryId), imageId, imageStorage);
    }

    public InquiryDetail accept(Integer adminAccountId, Integer inquiryId) {
        CustomInquiry inquiry = lockPending(inquiryId, "xác nhận");
        process(inquiry, CustomInquiry.ACCEPTED, adminAccountId);
        notifyCustomer(inquiry, NotificationType.CUSTOM_INQUIRY_ACCEPTED,
                "Yêu cầu custom " + inquiry.getInquiryCode() + " đã được tiếp nhận",
                "Cảm ơn bạn đã tin chọn LoveTee! Chúng tôi sẽ liên hệ với bạn qua số " + formatPhone(inquiry.getContactPhone())
                        + " (gọi điện hoặc Zalo) để tư vấn thiết kế và báo giá. Nếu sau 24 giờ bạn vẫn chưa nhận được liên hệ,"
                        + " mong bạn thông cảm và gọi hotline/Zalo " + properties.hotlineDisplay() + " để được hỗ trợ ngay.");
        log.info("Custom inquiry {} accepted by account {}", inquiry.getInquiryCode(), adminAccountId);
        return toDetail(inquiry);
    }

    public InquiryDetail cancel(Integer adminAccountId, Integer inquiryId, String reason) {
        String trimmed = reason == null ? "" : reason.trim();
        if (trimmed.length() < 5) {
            throw new BadRequestException("Lý do hủy từ 5 ký tự trở lên");
        }
        CustomInquiry inquiry = lockPending(inquiryId, "hủy");
        inquiry.setCancelReason(trimmed);
        process(inquiry, CustomInquiry.CANCELLED, adminAccountId);
        notifyCustomer(inquiry, NotificationType.CUSTOM_INQUIRY_CANCELLED,
                "Yêu cầu custom " + inquiry.getInquiryCode() + " chưa thể thực hiện",
                "Rất tiếc, LoveTee chưa thể thực hiện yêu cầu này. Lý do: " + trimmed
                        + ". Nếu cần trao đổi thêm, bạn vui lòng liên hệ hotline/Zalo " + properties.hotlineDisplay() + ".");
        log.info("Custom inquiry {} cancelled by account {}", inquiry.getInquiryCode(), adminAccountId);
        return toDetail(inquiry);
    }

    /** Re-checked on the locked row: an inquiry is processed once (409 for the second admin). */
    private CustomInquiry lockPending(Integer inquiryId, String action) {
        CustomInquiry inquiry = inquiryRepository.findForUpdate(inquiryId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy yêu cầu custom"));
        if (!CustomInquiry.PENDING.equals(inquiry.getStatus())) {
            throw new ConflictException("Yêu cầu " + inquiry.getInquiryCode() + " đã được xử lý ("
                    + CustomInquiryMapper.statusLabel(inquiry.getStatus()).toLowerCase() + "), không thể " + action + " nữa");
        }
        return inquiry;
    }

    private void process(CustomInquiry inquiry, String status, Integer adminAccountId) {
        LocalDateTime now = now();
        inquiry.setStatus(status);
        inquiry.setProcessedByAccountId(adminAccountId);
        inquiry.setProcessedAt(now);
        inquiry.setUpdatedAt(now);
        inquiryRepository.save(inquiry);
    }

    private void notifyCustomer(CustomInquiry inquiry, NotificationType type, String title, String content) {
        customerProfileRepository.findById(inquiry.getCustomerId())
                .ifPresent(profile -> notificationService.notify(profile.getAccountId(), type, title, content,
                        NotificationRefType.CUSTOM_INQUIRY, inquiry.getInquiryId().longValue()));
    }

    private CustomInquiry find(Integer inquiryId) {
        return inquiryRepository.findById(inquiryId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy yêu cầu custom"));
    }

    private InquiryDetail toDetail(CustomInquiry inquiry) {
        String processedBy = inquiry.getProcessedByAccountId() == null ? null
                : accountDirectory.displayNames(List.of(inquiry.getProcessedByAccountId())).get(inquiry.getProcessedByAccountId());
        return CustomInquiryMapper.toDetail(inquiry, processedBy, now());
    }

    private static Specification<CustomInquiry> matching(Tab tab, String status, String keyword,
                                                         LocalDate fromDate, LocalDate toDate) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (tab == Tab.PENDING) {
                predicates.add(cb.equal(root.get("status"), CustomInquiry.PENDING));
            } else if (status != null && !status.isBlank()) {
                predicates.add(cb.equal(root.get("status"), status));
            } else {
                predicates.add(root.get("status").in(CustomInquiry.ACCEPTED, CustomInquiry.CANCELLED));
            }
            Predicate matchesKeyword = KeywordSearch.anyContains(cb, keyword, root.get("inquiryCode"),
                    root.get("contactName"), root.get("contactPhone"), root.get("zaloPhone"));
            if (matchesKeyword != null) {
                predicates.add(matchesKeyword);
            }
            Predicate sent = DateRanges.within(cb, root.<LocalDateTime>get("createdAt"), fromDate, toDate);
            if (sent != null) {
                predicates.add(sent);
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    /** "0912345678" -> "0912 345 678". */
    static String formatPhone(String phone) {
        return phone != null && phone.length() == 10
                ? phone.substring(0, 4) + " " + phone.substring(4, 7) + " " + phone.substring(7) : phone;
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
    }
}
