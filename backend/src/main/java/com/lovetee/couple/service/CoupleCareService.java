package com.lovetee.couple.service;

import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.couple.dto.response.CoupleMomentResponse;
import com.lovetee.couple.entity.Couple;
import com.lovetee.couple.entity.CoupleGreeting;
import com.lovetee.couple.entity.CoupleStatus;
import com.lovetee.couple.repository.CoupleGreetingRepository;
import com.lovetee.couple.repository.CoupleRepository;
import com.lovetee.couple.repository.MilestoneRepository;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.notification.entity.NotificationRefType;
import com.lovetee.notification.entity.NotificationType;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.voucher.entity.CustomerVoucher;
import com.lovetee.voucher.service.VoucherService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * "Lịch kỷ niệm": the couples whose next moment (Love Milestone or whole year together) comes within a few days, and
 * the shop's greeting to both members (a notification, optionally a voucher shared by the couple). One greeting per
 * moment: a second one is refused so a couple is never spammed.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class CoupleCareService {

    public static final int MAX_DAYS_AHEAD = 90;

    private final CoupleRepository coupleRepository;
    private final CoupleGreetingRepository greetingRepository;
    private final MilestoneRepository milestoneRepository;
    private final CoupleViewAssembler assembler;
    private final LoveDayCalculator loveDayCalculator;
    private final NotificationService notificationService;
    private final VoucherService voucherService;

    /** Active couples whose next moment is within daysAhead days (0..90), soonest first. */
    @Transactional(readOnly = true)
    public List<CoupleMomentResponse> upcoming(int daysAhead) {
        int within = Math.max(0, Math.min(MAX_DAYS_AHEAD, daysAhead));
        LocalDateTime now = loveDayCalculator.now();
        var milestones = milestoneRepository.findByIsActiveTrueOrderByRequiredDaysAsc();
        List<Couple> couples = coupleRepository.findByStatusAndPairedAtNotNull(CoupleStatus.ACTIVE.getCode());
        Map<Long, CustomerProfile> profiles = assembler.profilesOf(couples.stream()
                .flatMap(couple -> Stream.of(couple.getOwnerCustomerId(), couple.getPartnerCustomerId()))
                .filter(Objects::nonNull).toList());
        Map<String, CoupleGreeting> greetings = greetingRepository
                .findByCoupleIdIn(couples.stream().map(Couple::getCoupleId).toList()).stream()
                .collect(Collectors.toMap(greeting -> greeting.getCoupleId() + ":" + greeting.getMomentDays(),
                        Function.identity(), (first, second) -> first));
        List<CoupleMomentResponse> result = new ArrayList<>();
        for (Couple couple : couples) {
            long loveDays = LoveDayCalculator.loveDays(couple.getAnniversaryDate(), now);
            NextLoveMoment next = NextLoveMoment.of(couple.getAnniversaryDate(), loveDays, now.toLocalDate(), milestones);
            if (next.daysLeft() > within) {
                continue;
            }
            CoupleGreeting greeting = greetings.get(couple.getCoupleId() + ":" + next.days());
            LocalDate momentDate = couple.getAnniversaryDate().plusDays(next.days());
            result.add(new CoupleMomentResponse(couple.getCoupleId(), couple.getCoupleName(),
                    CoupleViewAssembler.adminMember(couple.getOwnerCustomerId(), profiles),
                    CoupleViewAssembler.adminMember(couple.getPartnerCustomerId(), profiles),
                    loveDays, next.name(), next.days(), next.daysLeft(), momentDate,
                    greeting == null ? null : greeting.getSentAt(),
                    Stream.of(couple.getOwnerCustomerId(), couple.getPartnerCustomerId())
                            .filter(id -> id != null && profiles.containsKey(id.longValue())
                                    && profiles.get(id.longValue()).getAccountId() == null)
                            .map(id -> CoupleViewAssembler.adminMember(id, profiles)).toList()));
        }
        result.sort(Comparator.comparingLong(CoupleMomentResponse::daysLeft).thenComparing(CoupleMomentResponse::coupleId));
        return result;
    }

    /**
     * Greets both members for their next moment: a notification to each one with an account and, when voucherId is
     * given, a voucher of "Quản lý voucher" shared by the couple. 409 when they were already greeted for it.
     */
    public CoupleMomentResponse greet(Integer accountId, Integer coupleId, String message, Integer voucherId) {
        Couple couple = coupleRepository.findById(coupleId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy cặp đôi #" + coupleId));
        if (!CoupleStatus.ACTIVE.is(couple.getStatus()) || couple.getPairedAt() == null) {
            throw new ConflictException("Chỉ gửi lời chúc cho cặp đôi đang bên nhau");
        }
        LocalDateTime now = loveDayCalculator.now();
        long loveDays = LoveDayCalculator.loveDays(couple.getAnniversaryDate(), now);
        NextLoveMoment next = NextLoveMoment.of(couple.getAnniversaryDate(), loveDays, now.toLocalDate(),
                milestoneRepository.findByIsActiveTrueOrderByRequiredDaysAsc());
        if (greetingRepository.existsByCoupleIdAndMomentDays(coupleId, next.days())) {
            throw new ConflictException("Đã gửi lời chúc cho mốc \"" + next.name() + "\" của cặp đôi này rồi");
        }
        CustomerVoucher voucher = voucherId == null ? null
                : voucherService.issueGreetingVoucher(couple.getOwnerCustomerId(), coupleId, voucherId);
        String title = "LoveTee chúc mừng " + (couple.getCoupleName() == null ? "hai bạn" : couple.getCoupleName());
        String content = message.trim() + (voucher == null ? ""
                : " Shop tặng hai bạn voucher " + voucher.getVoucher().getCode() + ", xem trong Ví voucher.");
        Map<Long, CustomerProfile> profiles = assembler.profilesOf(
                Arrays.asList(couple.getOwnerCustomerId(), couple.getPartnerCustomerId()));
        profiles.values().forEach(profile -> notificationService.notify(profile.getAccountId(), NotificationType.SYSTEM,
                title, content, voucher == null ? null : NotificationRefType.CUSTOMER_VOUCHER,
                voucher == null ? null : voucher.getCustomerVoucherId().longValue()));
        greetingRepository.save(CoupleGreeting.builder()
                .coupleId(coupleId)
                .momentName(next.name())
                .momentDays(next.days())
                .message(content.length() > 500 ? content.substring(0, 500) : content)
                .customerVoucherId(voucher == null ? null : voucher.getCustomerVoucherId())
                .sentByAccountId(accountId)
                .sentAt(now)
                .build());
        log.info("Account {} greeted couple {} for {} (voucher {})", accountId, coupleId, next.name(), voucherId);
        return upcoming(MAX_DAYS_AHEAD).stream().filter(item -> item.coupleId().equals(coupleId)).findFirst()
                .orElse(null);
    }
}
