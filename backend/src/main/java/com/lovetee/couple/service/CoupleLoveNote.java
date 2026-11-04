package com.lovetee.couple.service;

import com.lovetee.couple.entity.Couple;
import com.lovetee.couple.repository.CoupleRepository;
import com.lovetee.couple.repository.MilestoneRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Locale;
import java.util.Optional;

/**
 * The line printed at the bottom of the receipt of a customer in love: a wish for their coming moment when it is
 * near ("Chúc Thư & Huy sắp tròn 3 năm yêu! Còn 5 ngày nữa."), otherwise a thank-you with their love days.
 */
@Component
@RequiredArgsConstructor
public class CoupleLoveNote {

    /** A moment this close is wished for on the receipt. */
    static final int SOON_DAYS = 30;

    private final CoupleRepository coupleRepository;
    private final MilestoneRepository milestoneRepository;
    private final LoveDayCalculator loveDayCalculator;

    /** Empty for a walk-in sale or a single customer. */
    @Transactional(readOnly = true)
    public Optional<String> forCustomer(Long customerId) {
        if (customerId == null) {
            return Optional.empty();
        }
        return coupleRepository.findActiveCoupleOfCustomer(customerId.intValue())
                .filter(couple -> couple.getAnniversaryDate() != null)
                .map(this::noteOf);
    }

    private String noteOf(Couple couple) {
        LocalDateTime now = loveDayCalculator.now();
        long loveDays = LoveDayCalculator.loveDays(couple.getAnniversaryDate(), now);
        NextLoveMoment next = NextLoveMoment.of(couple.getAnniversaryDate(), loveDays, now.toLocalDate(),
                milestoneRepository.findByIsActiveTrueOrderByRequiredDaysAsc());
        return text(couple.getCoupleName(), loveDays, next);
    }

    static String text(String coupleName, long loveDays, NextLoveMoment next) {
        String names = coupleName == null || coupleName.isBlank() ? "hai bạn" : coupleName.trim();
        String moment = next.name().substring(0, 1).toLowerCase(Locale.ROOT) + next.name().substring(1);
        if (next.daysLeft() == 0) {
            return "Chúc mừng " + names + " hôm nay " + moment + "! LoveTee chúc hai bạn mãi hạnh phúc.";
        }
        if (next.daysLeft() <= SOON_DAYS) {
            return "Chúc " + names + " sắp " + moment + "! Còn " + next.daysLeft() + " ngày nữa.";
        }
        return "Cảm ơn " + names + " · " + String.format(Locale.ROOT, "%,d", loveDays).replace(',', '.')
                + " ngày bên nhau. Mãi yêu nhau nhé!";
    }
}
