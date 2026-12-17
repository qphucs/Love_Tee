package com.lovetee.schedule;

import com.lovetee.account.service.AccountDirectory;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.pos.repository.PosShiftRepository;
import com.lovetee.schedule.ScheduleDtos.AssignRequest;
import com.lovetee.schedule.ScheduleDtos.CopyWeekRequest;
import com.lovetee.schedule.ScheduleDtos.RegisterRequest;
import com.lovetee.staff.StaffProfile;
import com.lovetee.staff.StaffProfileRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.*;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Lịch làm: no overlapping shifts, decisions once, and when a sales shift may be opened. */
class WorkScheduleServiceTest {

    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    /** Wednesday 2026-12-16, 07:50 in the shop. */
    private static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 16, 7, 50);
    private static final LocalDate TODAY = NOW.toLocalDate();

    private final WorkShiftTemplateRepository templates = mock(WorkShiftTemplateRepository.class);
    private final WorkScheduleRepository schedules = mock(WorkScheduleRepository.class);
    private final StaffProfileRepository staff = mock(StaffProfileRepository.class);
    private final PosShiftRepository shifts = mock(PosShiftRepository.class);
    private final List<WorkSchedule> rows = new ArrayList<>();
    private WorkScheduleService service;

    private final WorkShiftTemplate morning = WorkShiftTemplate.builder().templateId(1).name("Ca sáng")
            .startTime(LocalTime.of(8, 0)).endTime(LocalTime.of(16, 0)).isActive(true).build();
    private final WorkShiftTemplate afternoon = WorkShiftTemplate.builder().templateId(2).name("Ca chiều")
            .startTime(LocalTime.of(14, 0)).endTime(LocalTime.of(22, 0)).isActive(true).build();

    @BeforeEach
    void setUp() {
        AccountDirectory accounts = mock(AccountDirectory.class);
        when(accounts.displayNames(any())).thenReturn(Map.of());
        service = new WorkScheduleService(templates, schedules, staff, shifts, accounts, mock(NotificationService.class),
                Clock.fixed(NOW.atZone(ZONE).toInstant(), ZONE));
        when(templates.findById(1)).thenReturn(Optional.of(morning));
        when(templates.findById(2)).thenReturn(Optional.of(afternoon));
        StaffProfile pos1 = StaffProfile.builder().staffId(5).fullName("Lê Thu Ngân").staffCode("NV005").isActive(true).build();
        when(staff.findById(5)).thenReturn(Optional.of(pos1));
        when(staff.findAllById(any())).thenReturn(List.of(pos1));
        when(schedules.saveAndFlush(any(WorkSchedule.class))).thenAnswer(call -> {
            WorkSchedule saved = call.getArgument(0);
            if (saved.getScheduleId() == null) {
                saved.setScheduleId(rows.size() + 1);
                rows.add(saved);
            }
            return saved;
        });
        when(schedules.save(any(WorkSchedule.class))).thenAnswer(call -> call.getArgument(0));
        when(schedules.activeOf(anyInt(), any())).thenAnswer(call -> rows.stream()
                .filter(row -> row.getStaffId().equals(call.getArgument(0)) && row.getWorkDate().equals(call.getArgument(1)) && row.isActive())
                .toList());
        when(schedules.findForUpdate(anyInt())).thenAnswer(call -> rows.stream()
                .filter(row -> row.getScheduleId().equals(call.getArgument(0))).findFirst());
        when(schedules.findById(anyInt())).thenAnswer(call -> rows.stream()
                .filter(row -> row.getScheduleId().equals(call.getArgument(0))).findFirst());
        when(schedules.search(any(), any(), any(), any())).thenAnswer(call -> rows.stream()
                .filter(row -> !row.getWorkDate().isBefore(call.getArgument(0)) && !row.getWorkDate().isAfter(call.getArgument(1)))
                .filter(row -> call.getArgument(2) == null || row.getStaffId().equals(call.getArgument(2)))
                .filter(row -> call.getArgument(3) == null || row.getStatus().equals(call.getArgument(3)))
                .toList());
    }

    private AssignRequest assign(LocalDate day, int templateId) {
        AssignRequest request = new AssignRequest();
        request.setStaffId(5);
        request.setWorkDate(day);
        request.setTemplateId(templateId);
        return request;
    }

    private RegisterRequest register(LocalDate day, int templateId) {
        RegisterRequest request = new RegisterRequest();
        request.setWorkDate(day);
        request.setTemplateId(templateId);
        return request;
    }

    @Test
    void theAdminPlacesAShiftApprovedAtOnceWithTheTemplateHours() {
        var view = service.assign(1, assign(TODAY, 1));

        assertThat(view.status()).isEqualTo("approved");
        assertThat(view.startTime()).isEqualTo(LocalTime.of(8, 0));
        assertThat(view.endTime()).isEqualTo(LocalTime.of(16, 0));
    }

    @Test
    void twoShiftsOfOnePersonNeverOverlap() {
        service.assign(1, assign(TODAY, 1));

        // Ca chiều 14:00–22:00 overlaps Ca sáng 08:00–16:00 for the same person
        assertThatThrownBy(() -> service.register(5, register(TODAY, 2)))
                .isInstanceOf(ConflictException.class).hasMessageContaining("Trùng giờ");
        // the next day is free
        assertThat(service.register(5, register(TODAY.plusDays(1), 2)).status()).isEqualTo("pending");
    }

    @Test
    void noShiftForAPastDay() {
        assertThatThrownBy(() -> service.assign(1, assign(TODAY.minusDays(1), 1)))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("đã qua");
    }

    @Test
    void aRequestIsDecidedOnceAndARejectionNeedsAReason() {
        Integer id = service.register(5, register(TODAY.plusDays(1), 1)).scheduleId();

        assertThatThrownBy(() -> service.decide(1, id, false, " "))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("lý do");
        assertThat(service.decide(1, id, true, null).status()).isEqualTo("approved");
        assertThatThrownBy(() -> service.decide(1, id, true, null))
                .isInstanceOf(ConflictException.class).hasMessageContaining("đã được xử lý");
    }

    @Test
    void aSalesShiftOpensFrom15MinutesBeforeTheStartUntilTheEnd() {
        assertThat(service.openable(5).canOpen()).isFalse(); // nothing planned today
        service.assign(1, assign(TODAY, 1));

        // 07:50 is 10 minutes before 08:00
        var openable = service.openable(5);
        assertThat(openable.canOpen()).isTrue();
        assertThat(openable.schedule().shiftName()).isEqualTo("Ca sáng");
        assertThat(service.requireOpenable(5).getScheduleId()).isEqualTo(1);
    }

    @Test
    void tooEarlyOrAfterTheEndTheShiftCannotBeOpened() {
        WorkSchedule later = WorkSchedule.builder().scheduleId(10).staffId(5).workDate(TODAY).shiftName("Ca chiều")
                .startTime(LocalTime.of(14, 0)).endTime(LocalTime.of(22, 0)).status("approved").source("admin").build();
        WorkSchedule ended = WorkSchedule.builder().scheduleId(11).staffId(5).workDate(TODAY).shiftName("Ca đêm")
                .startTime(LocalTime.of(0, 0)).endTime(LocalTime.of(7, 0)).status("approved").source("admin").build();
        rows.add(later);
        rows.add(ended);

        var openable = service.openable(5);
        assertThat(openable.canOpen()).isFalse();
        assertThat(openable.reason()).contains("14:00").contains("13:45");
        assertThatThrownBy(() -> service.requireOpenable(5)).isInstanceOf(ConflictException.class);
    }

    @Test
    void aPendingRequestDoesNotOpenAShift() {
        service.register(5, register(TODAY, 1));
        assertThat(service.openable(5).canOpen()).isFalse();
    }

    @Test
    void copyingAWeekSkipsOverlapsAndPastDays() {
        LocalDate lastMonday = LocalDate.of(2026, 12, 7);
        LocalDate thisMonday = LocalDate.of(2026, 12, 14);
        rows.add(WorkSchedule.builder().scheduleId(20).staffId(5).workDate(lastMonday).templateId(1).shiftName("Ca sáng")
                .startTime(LocalTime.of(8, 0)).endTime(LocalTime.of(16, 0)).status("approved").source("admin").build());
        rows.add(WorkSchedule.builder().scheduleId(21).staffId(5).workDate(lastMonday.plusDays(3)).templateId(1).shiftName("Ca sáng")
                .startTime(LocalTime.of(8, 0)).endTime(LocalTime.of(16, 0)).status("approved").source("admin").build());
        rows.add(WorkSchedule.builder().scheduleId(22).staffId(5).workDate(lastMonday.plusDays(4)).templateId(2).shiftName("Ca chiều")
                .startTime(LocalTime.of(14, 0)).endTime(LocalTime.of(22, 0)).status("approved").source("admin").build());
        // already planned this Friday: Ca sáng overlaps the copied Ca chiều
        rows.add(WorkSchedule.builder().scheduleId(23).staffId(5).workDate(thisMonday.plusDays(4)).templateId(1).shiftName("Ca sáng")
                .startTime(LocalTime.of(8, 0)).endTime(LocalTime.of(16, 0)).status("approved").source("admin").build());
        rows.forEach(row -> row.setCreatedAt(NOW));
        CopyWeekRequest request = new CopyWeekRequest();
        request.setFromMonday(lastMonday);
        request.setToMonday(thisMonday);

        var result = service.copyWeek(1, request);

        // Monday 14/12 is past, Thursday 17/12 copied, Friday 18/12 overlaps
        assertThat(result.created()).isEqualTo(1);
        assertThat(result.skipped()).isEqualTo(2);
        assertThat(result.skippedReasons()).anyMatch(reason -> reason.contains("ngày đã qua"))
                .anyMatch(reason -> reason.contains("trùng Ca sáng"));
    }
}
