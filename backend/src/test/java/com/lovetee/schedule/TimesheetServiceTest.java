package com.lovetee.schedule;

import com.lovetee.account.service.AccountDirectory;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.pos.entity.PosShift;
import com.lovetee.pos.repository.PosShiftRepository;
import com.lovetee.schedule.ScheduleDtos.AdjustmentRequest;
import com.lovetee.schedule.ScheduleDtos.TimesheetDay;
import com.lovetee.staff.StaffProfile;
import com.lovetee.staff.StaffProfileRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.*;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** Bảng công: only time inside the planned hours counts; late, early, absent; adjustments; hourly pay. */
class TimesheetServiceTest {

    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final LocalDate DAY = LocalDate.of(2026, 12, 15);
    private static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 17, 9, 0);

    private static WorkSchedule morning(int id, LocalDate day) {
        return WorkSchedule.builder().scheduleId(id).staffId(5).workDate(day).shiftName("Ca sáng")
                .startTime(LocalTime.of(8, 0)).endTime(LocalTime.of(16, 0)).status("approved").source("admin").build();
    }

    private static PosShift shift(int scheduleId, LocalDateTime opened, LocalDateTime closed) {
        return PosShift.builder().shiftId(scheduleId * 10).staffId(5).scheduleId(scheduleId).openedAt(opened).closedAt(closed)
                .initialCash(BigDecimal.ZERO).build();
    }

    @Test
    void stayingLongerIsNotPaidAndArrivingEarlyCountsFromTheStart() {
        TimesheetDay day = TimesheetService.day(morning(1, DAY),
                List.of(shift(1, DAY.atTime(7, 45), DAY.atTime(17, 30))), NOW);

        assertThat(day.workedMinutes()).isEqualTo(480);
        assertThat(day.lateMinutes()).isZero();
        assertThat(day.earlyMinutes()).isZero();
        assertThat(day.state()).isEqualTo("ok");
    }

    @Test
    void arrivingLateAndLeavingEarlyLoseThoseMinutes() {
        TimesheetDay day = TimesheetService.day(morning(1, DAY),
                List.of(shift(1, DAY.atTime(8, 20), DAY.atTime(15, 30))), NOW);

        assertThat(day.lateMinutes()).isEqualTo(20);
        assertThat(day.earlyMinutes()).isEqualTo(30);
        assertThat(day.workedMinutes()).isEqualTo(430);
        assertThat(day.state()).isEqualTo("late_early");
    }

    @Test
    void aPlannedShiftWithoutASalesShiftIsAbsentOnceItEnded() {
        assertThat(TimesheetService.day(morning(1, DAY), List.of(), NOW).state()).isEqualTo("absent");
        assertThat(TimesheetService.day(morning(2, NOW.toLocalDate().plusDays(1)), List.of(), NOW).state()).isEqualTo("upcoming");
    }

    @Test
    void twoSalesShiftsInOnePlannedShiftAddUp() {
        TimesheetDay day = TimesheetService.day(morning(1, DAY), List.of(
                shift(1, DAY.atTime(8, 0), DAY.atTime(12, 0)),
                shift(1, DAY.atTime(13, 0), DAY.atTime(16, 0))), NOW);

        assertThat(day.workedMinutes()).isEqualTo(420);
        assertThat(day.state()).isEqualTo("ok");
    }

    @Test
    void aFullShiftIsOneDayAndAShiftClosedHoursLaterIsFlagged() {
        TimesheetDay full = TimesheetService.day(morning(1, DAY), List.of(shift(1, DAY.atTime(7, 50), DAY.atTime(16, 5))), NOW);
        TimesheetDay forgot = TimesheetService.day(morning(2, DAY), List.of(shift(2, DAY.atTime(8, 0), DAY.plusDays(1).atTime(1, 30))), NOW);
        TimesheetDay open = TimesheetService.day(morning(3, DAY), List.of(shift(3, DAY.atTime(8, 0), null)), NOW);

        assertThat(full.workUnits()).isEqualByComparingTo("1.00");
        assertThat(full.forgotClose()).isFalse();
        assertThat(forgot.forgotClose()).isTrue();
        assertThat(forgot.workedMinutes()).isEqualTo(480);
        assertThat(open.forgotClose()).isTrue();
    }

    @Test
    void payIsTheHourlyWageTimesTheHoursRoundedToTheDong() {
        assertThat(TimesheetService.pay(450, BigDecimal.valueOf(25_000))).isEqualByComparingTo("187500");
        assertThat(TimesheetService.pay(7, BigDecimal.valueOf(25_000))).isEqualByComparingTo("2917");
        assertThat(TimesheetService.pay(480, null)).isEqualByComparingTo("0");
    }

    @Test
    void theTimesheetAddsAdjustmentsAndPays() {
        WorkScheduleRepository schedules = mock(WorkScheduleRepository.class);
        TimesheetAdjustmentRepository adjustments = mock(TimesheetAdjustmentRepository.class);
        PosShiftRepository shifts = mock(PosShiftRepository.class);
        StaffProfileRepository staff = mock(StaffProfileRepository.class);
        AccountDirectory accounts = mock(AccountDirectory.class);
        when(accounts.displayNames(any())).thenReturn(Map.of(1, "Quản trị"));
        when(schedules.search(any(), any(), any(), any())).thenReturn(List.of(morning(1, DAY), morning(2, DAY.plusDays(1))));
        when(shifts.findByScheduleIdIn(any())).thenReturn(List.of(shift(1, DAY.atTime(8, 30), DAY.atTime(16, 0))));
        when(adjustments.findByWorkDateBetweenOrderByWorkDateAscAdjustmentIdAsc(any(), any())).thenReturn(List.of(
                TimesheetAdjustment.builder().adjustmentId(1).staffId(5).workDate(DAY).minutes(60).reason("Kiểm kho sau ca")
                        .createdByAccountId(1).createdAt(NOW).build()));
        when(staff.findAllById(any())).thenReturn(List.of(StaffProfile.builder().staffId(5).staffCode("NV005")
                .fullName("Lê Thu Ngân").hourlyWage(BigDecimal.valueOf(30_000)).build()));
        TimesheetService service = new TimesheetService(schedules, adjustments, shifts, staff, accounts,
                Clock.fixed(NOW.atZone(ZONE).toInstant(), ZONE));

        var sheet = service.timesheet(DAY, DAY.plusDays(1), null);

        var row = sheet.rows().get(0);
        assertThat(row.plannedMinutes()).isEqualTo(960);
        assertThat(row.workedMinutes()).isEqualTo(450);
        assertThat(row.adjustmentMinutes()).isEqualTo(60);
        assertThat(row.payableMinutes()).isEqualTo(510);
        assertThat(row.lateCount()).isEqualTo(1);
        assertThat(row.absentCount()).isEqualTo(1);
        assertThat(row.pay()).isEqualByComparingTo("255000");
        assertThat(sheet.totalPay()).isEqualByComparingTo("255000");
        // ngày công: 450 / 480 = 0.94, absent = 0, +60 minutes = 0.13
        assertThat(row.workUnits()).isEqualByComparingTo("1.07");
        assertThat(row.dueShifts()).isEqualTo(2);
        assertThat(row.workedShifts()).isEqualTo(1);
        assertThat(row.lateMinutes()).isEqualTo(30);
        assertThat(service.export(DAY, DAY.plusDays(1), null)).isNotEmpty();
    }

    @Test
    void anAdjustmentNeedsMinutesAndAPastDay() {
        StaffProfileRepository staff = mock(StaffProfileRepository.class);
        when(staff.findById(5)).thenReturn(java.util.Optional.of(StaffProfile.builder().staffId(5).build()));
        TimesheetService service = new TimesheetService(mock(WorkScheduleRepository.class), mock(TimesheetAdjustmentRepository.class),
                mock(PosShiftRepository.class), staff, mock(AccountDirectory.class), Clock.fixed(NOW.atZone(ZONE).toInstant(), ZONE));
        AdjustmentRequest request = new AdjustmentRequest();
        request.setStaffId(5);
        request.setWorkDate(NOW.toLocalDate().plusDays(1));
        request.setMinutes(30);
        request.setReason("Ở lại kiểm kho");

        assertThatThrownBy(() -> service.adjust(1, request)).isInstanceOf(BadRequestException.class).hasMessageContaining("chưa tới");
        request.setWorkDate(DAY);
        request.setMinutes(0);
        assertThatThrownBy(() -> service.adjust(1, request)).isInstanceOf(BadRequestException.class).hasMessageContaining("khác 0");
    }
}
