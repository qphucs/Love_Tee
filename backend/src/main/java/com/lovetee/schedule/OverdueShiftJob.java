package com.lovetee.schedule;

import com.lovetee.notification.entity.NotificationType;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.pos.entity.PosShift;
import com.lovetee.pos.repository.PosShiftRepository;
import com.lovetee.staff.StaffProfileRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;

/** Every 10 minutes: tells the admins once about a sales shift still open 2 hours after its schedule ended. */
@Slf4j
@Component
@RequiredArgsConstructor
public class OverdueShiftJob {

    static final int OVERDUE_HOURS = 2;

    private final PosShiftRepository shiftRepository;
    private final WorkScheduleRepository scheduleRepository;
    private final StaffProfileRepository staffProfileRepository;
    private final NotificationService notificationService;
    private final Clock clock;

    @Scheduled(fixedDelayString = "${lovetee.shift.overdue-check-ms:600000}", initialDelayString = "${lovetee.shift.overdue-check-ms:600000}")
    @Transactional
    public void remind() {
        try {
            LocalDateTime now = LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
            int told = 0;
            for (PosShift shift : shiftRepository.findOpenScheduledNotNotified()) {
                WorkSchedule schedule = scheduleRepository.findById(shift.getScheduleId()).orElse(null);
                if (schedule == null || now.isBefore(schedule.endsAt().plusHours(OVERDUE_HOURS))) {
                    continue;
                }
                String name = staffProfileRepository.findById(shift.getStaffId()).map(profile -> profile.getFullName())
                        .orElse("Nhân viên #" + shift.getStaffId());
                notificationService.notifyStaff(NotificationType.SYSTEM, "Ca bán hàng chưa đóng: " + name,
                        name + " chưa đóng ca " + schedule.getShiftName() + " (kết thúc "
                                + schedule.getEndTime().format(DateTimeFormatter.ofPattern("HH:mm")) + " ngày "
                                + schedule.getWorkDate().format(DateTimeFormatter.ofPattern("dd/MM")) + "). Vào Lịch sử ca để đóng hộ và đếm két.",
                        null, null);
                shift.setOverdueNotifiedAt(now);
                shiftRepository.save(shift);
                told++;
            }
            if (told > 0) {
                log.info("{} overdue sales shift(s) reported to the admins", told);
            }
        } catch (RuntimeException e) {
            log.error("Overdue shift job failed", e);
        }
    }
}
