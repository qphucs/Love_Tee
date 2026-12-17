package com.lovetee.schedule;

import com.lovetee.account.service.AccountDirectory;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.notification.entity.NotificationType;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.pos.repository.PosShiftRepository;
import com.lovetee.schedule.ScheduleDtos.*;
import com.lovetee.staff.StaffProfile;
import com.lovetee.staff.StaffProfileRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.*;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Work schedules ("lịch làm"). Shifts of the day come from templates (Ca sáng 08:00–16:00, Ca chiều 14:00–22:00 by
 * default). The admin places staff on shifts (approved at once) and copies a week; a staff member asks for a shift
 * (pending) and the admin approves or rejects it. A staff member never has two shifts whose hours overlap on one day.
 * A sales shift ("mở ca") can be opened only for an approved schedule of today, from 15 minutes before it starts
 * until it ends ({@link #openable}).
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class WorkScheduleService {

    /** A sales shift may be opened this many minutes before the planned start. */
    public static final int EARLY_OPEN_MINUTES = 15;
    static final Map<String, String> STATUSES = Map.of(WorkSchedule.PENDING, "Chờ duyệt", WorkSchedule.APPROVED, "Đã duyệt",
            WorkSchedule.REJECTED, "Từ chối", WorkSchedule.CANCELLED, "Đã huỷ");
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter HOUR = DateTimeFormatter.ofPattern("HH:mm");

    private final WorkShiftTemplateRepository templateRepository;
    private final WorkScheduleRepository scheduleRepository;
    private final StaffProfileRepository staffProfileRepository;
    private final PosShiftRepository shiftRepository;
    private final AccountDirectory accountDirectory;
    private final NotificationService notificationService;
    private final Clock clock;

    // ---------------------------------------------------------------- templates

    @Transactional(readOnly = true)
    public List<TemplateView> templates(boolean activeOnly) {
        return templateRepository.findAllByOrderByStartTimeAscTemplateIdAsc().stream()
                .filter(template -> !activeOnly || Boolean.TRUE.equals(template.getIsActive()))
                .map(WorkScheduleService::view).toList();
    }

    /** Creates (templateId null) or edits a template; shifts already planned keep their own hours. */
    public TemplateView saveTemplate(Integer templateId, TemplateRequest request) {
        if (!request.getEndTime().isAfter(request.getStartTime())) {
            throw new BadRequestException("Giờ kết thúc phải sau giờ bắt đầu (ca không qua đêm)");
        }
        WorkShiftTemplate template = templateId == null ? new WorkShiftTemplate()
                : templateRepository.findById(templateId).orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy ca #" + templateId));
        template.setName(request.getName().trim());
        template.setStartTime(request.getStartTime().truncatedTo(ChronoUnit.MINUTES));
        template.setEndTime(request.getEndTime().truncatedTo(ChronoUnit.MINUTES));
        template.setIsActive(request.getActive() == null || request.getActive());
        return view(templateRepository.save(template));
    }

    // ---------------------------------------------------------------- schedules

    /** Schedules between two dates; staffId / status null = all. */
    @Transactional(readOnly = true)
    public List<ScheduleView> search(LocalDate from, LocalDate to, Integer staffId, String status) {
        requireRange(from, to);
        return views(scheduleRepository.search(from, to, staffId, blankToNull(status)));
    }

    /** Every request waiting for the admin, nearest day first. */
    @Transactional(readOnly = true)
    public List<ScheduleView> pending() {
        return views(scheduleRepository.findByStatusOrderByWorkDateAscStartTimeAsc(WorkSchedule.PENDING));
    }

    /** The admin places a staff member on a shift: approved at once. */
    public ScheduleView assign(Integer adminAccountId, AssignRequest request) {
        StaffProfile staff = activeStaff(request.getStaffId());
        WorkShiftTemplate template = activeTemplate(request.getTemplateId());
        requireNotPast(request.getWorkDate(), template.getEndTime());
        WorkSchedule schedule = newSchedule(staff.getStaffId(), request.getWorkDate(), template, request.getNote(),
                WorkSchedule.APPROVED, WorkSchedule.BY_ADMIN);
        requireNoOverlap(schedule);
        schedule.setDecidedByAccountId(adminAccountId);
        schedule.setDecidedAt(now());
        WorkSchedule saved = scheduleRepository.saveAndFlush(schedule);
        notifyStaffMember(staff, "Bạn được xếp " + describe(saved), "Xem lịch làm của bạn để biết chi tiết.");
        return views(List.of(saved)).get(0);
    }

    /** A staff member asks for a shift: pending until the admin decides. */
    public ScheduleView register(Integer staffId, RegisterRequest request) {
        StaffProfile staff = activeStaff(staffId);
        WorkShiftTemplate template = activeTemplate(request.getTemplateId());
        requireNotPast(request.getWorkDate(), template.getEndTime());
        WorkSchedule schedule = newSchedule(staffId, request.getWorkDate(), template, request.getNote(),
                WorkSchedule.PENDING, WorkSchedule.BY_STAFF);
        requireNoOverlap(schedule);
        WorkSchedule saved = scheduleRepository.saveAndFlush(schedule);
        notificationService.notifyStaff(NotificationType.SYSTEM, "Đăng ký ca: " + staff.getFullName(),
                staff.getFullName() + " đăng ký " + describe(saved) + ". Vào Lịch làm để duyệt.", null, null);
        return views(List.of(saved)).get(0);
    }

    /** A staff member withdraws a shift request the admin has not decided yet. */
    public ScheduleView cancelOwn(Integer staffId, Integer scheduleId) {
        WorkSchedule schedule = locked(scheduleId);
        if (!schedule.getStaffId().equals(staffId)) {
            throw new ResourceNotFoundException("Không tìm thấy lịch #" + scheduleId);
        }
        if (!WorkSchedule.PENDING.equals(schedule.getStatus())) {
            throw new ConflictException("Chỉ huỷ được ca đang chờ duyệt. Ca đã duyệt muốn nghỉ hãy báo quản lý.");
        }
        schedule.setStatus(WorkSchedule.CANCELLED);
        return views(List.of(scheduleRepository.save(schedule))).get(0);
    }

    /** The admin takes a staff member off a shift (one already worked cannot be removed). */
    public ScheduleView remove(Integer adminAccountId, Integer scheduleId) {
        WorkSchedule schedule = locked(scheduleId);
        if (!schedule.isActive()) {
            throw new ConflictException("Lịch này đã " + STATUSES.get(schedule.getStatus()).toLowerCase(Locale.ROOT));
        }
        if (!shiftRepository.findByScheduleIdIn(List.of(scheduleId)).isEmpty()) {
            throw new ConflictException("Nhân viên đã mở ca bán hàng cho lịch này, không xoá được (chỉnh công trong Bảng công nếu cần)");
        }
        boolean wasApproved = WorkSchedule.APPROVED.equals(schedule.getStatus());
        schedule.setStatus(WorkSchedule.CANCELLED);
        schedule.setDecidedByAccountId(adminAccountId);
        schedule.setDecidedAt(now());
        WorkSchedule saved = scheduleRepository.save(schedule);
        if (wasApproved) {
            staffProfileRepository.findById(saved.getStaffId())
                    .ifPresent(staff -> notifyStaffMember(staff, "Lịch làm đã huỷ: " + describe(saved), "Quản lý đã bỏ ca này khỏi lịch của bạn."));
        }
        return views(List.of(saved)).get(0);
    }

    /** The admin approves or rejects a staff member's request. */
    public ScheduleView decide(Integer adminAccountId, Integer scheduleId, boolean approve, String note) {
        WorkSchedule schedule = locked(scheduleId);
        if (!WorkSchedule.PENDING.equals(schedule.getStatus())) {
            throw new ConflictException("Yêu cầu này đã được xử lý (" + STATUSES.get(schedule.getStatus()) + ")");
        }
        String reason = blankToNull(note);
        if (!approve && reason == null) {
            throw new BadRequestException("Vui lòng ghi lý do từ chối");
        }
        if (approve) {
            requireNotPast(schedule.getWorkDate(), schedule.getEndTime());
            requireNoOverlap(schedule);
        }
        schedule.setStatus(approve ? WorkSchedule.APPROVED : WorkSchedule.REJECTED);
        if (reason != null) {
            schedule.setNote(reason);
        }
        schedule.setDecidedByAccountId(adminAccountId);
        schedule.setDecidedAt(now());
        WorkSchedule saved = scheduleRepository.save(schedule);
        staffProfileRepository.findById(saved.getStaffId()).ifPresent(staff -> notifyStaffMember(staff,
                (approve ? "Đã duyệt " : "Không duyệt ") + describe(saved),
                approve ? "Ca đã vào lịch làm của bạn." : "Lý do: " + reason));
        return views(List.of(saved)).get(0);
    }

    /**
     * Copies the approved shifts of one week to another: same staff, same weekday, same hours. Shifts that would be
     * in the past, of a staff member who left, or that overlap a shift already planned are skipped (and listed).
     */
    public CopyWeekResult copyWeek(Integer adminAccountId, CopyWeekRequest request) {
        LocalDate from = request.getFromMonday();
        LocalDate to = request.getToMonday();
        if (from.getDayOfWeek() != DayOfWeek.MONDAY || to.getDayOfWeek() != DayOfWeek.MONDAY) {
            throw new BadRequestException("Tuần phải bắt đầu từ thứ Hai");
        }
        if (from.equals(to)) {
            throw new BadRequestException("Tuần gốc và tuần cần xếp phải khác nhau");
        }
        long shift = ChronoUnit.DAYS.between(from, to);
        int created = 0;
        List<String> skipped = new ArrayList<>();
        Map<Integer, StaffProfile> staff = new HashMap<>();
        for (WorkSchedule source : scheduleRepository.search(from, from.plusDays(6), null, WorkSchedule.APPROVED)) {
            StaffProfile member = staff.computeIfAbsent(source.getStaffId(), id -> staffProfileRepository.findById(id).orElse(null));
            String who = member == null ? "Nhân viên #" + source.getStaffId() : member.getFullName();
            LocalDate day = source.getWorkDate().plusDays(shift);
            WorkSchedule copy = WorkSchedule.builder()
                    .staffId(source.getStaffId()).workDate(day).templateId(source.getTemplateId())
                    .shiftName(source.getShiftName()).startTime(source.getStartTime()).endTime(source.getEndTime())
                    .status(WorkSchedule.APPROVED).source(WorkSchedule.BY_ADMIN)
                    .decidedByAccountId(adminAccountId).decidedAt(now()).createdAt(now()).build();
            String reason = member == null || !Boolean.TRUE.equals(member.getIsActive()) ? "đã nghỉ việc"
                    : !copy.endsAt().isAfter(now()) ? "ngày đã qua"
                    : overlap(copy).map(other -> "trùng " + other.getShiftName()).orElse(null);
            if (reason != null) {
                skipped.add(who + " " + DAY.format(day) + " " + copy.getShiftName() + ": " + reason);
                continue;
            }
            scheduleRepository.saveAndFlush(copy);
            created++;
        }
        log.info("Admin {} copied week {} to {}: {} created, {} skipped", adminAccountId, from, to, created, skipped.size());
        return new CopyWeekResult(created, skipped.size(), skipped);
    }

    /**
     * Can this staff member open a sales shift now? Yes for an approved schedule of today, from 15 minutes before its
     * start until its end. The window shows today's schedules either way.
     */
    @Transactional(readOnly = true)
    public OpenableView openable(Integer staffId) {
        LocalDateTime now = now();
        List<WorkSchedule> today = scheduleRepository.search(now.toLocalDate(), now.toLocalDate(), staffId, WorkSchedule.APPROVED);
        Optional<WorkSchedule> open = today.stream()
                .filter(schedule -> !now.isBefore(schedule.startsAt().minusMinutes(EARLY_OPEN_MINUTES)) && now.isBefore(schedule.endsAt()))
                .findFirst();
        List<ScheduleView> views = views(today);
        if (open.isPresent()) {
            ScheduleView chosen = views.stream().filter(view -> view.scheduleId().equals(open.get().getScheduleId())).findFirst().orElseThrow();
            return new OpenableView(true, null, chosen, views);
        }
        String reason;
        if (today.isEmpty()) {
            reason = "Hôm nay bạn không có ca làm đã duyệt. Đăng ký ca hoặc báo quản lý xếp lịch.";
        } else {
            Optional<WorkSchedule> next = today.stream().filter(schedule -> now.isBefore(schedule.startsAt())).findFirst();
            reason = next.map(schedule -> "Ca " + schedule.getShiftName() + " bắt đầu lúc " + HOUR.format(schedule.getStartTime())
                            + ". Bạn mở ca được từ " + HOUR.format(schedule.getStartTime().minusMinutes(EARLY_OPEN_MINUTES)) + ".")
                    .orElse("Ca làm hôm nay của bạn đã kết thúc.");
        }
        return new OpenableView(false, reason, null, views);
    }

    /** The schedule a sales shift is opened for; refused outside an approved shift (see {@link #openable}). */
    @Transactional(readOnly = true)
    public WorkSchedule requireOpenable(Integer staffId) {
        OpenableView openable = openable(staffId);
        if (!openable.canOpen()) {
            throw new ConflictException(openable.reason());
        }
        return scheduleRepository.findById(openable.schedule().scheduleId()).orElseThrow();
    }

    // ---------------------------------------------------------------- helpers

    private WorkSchedule newSchedule(Integer staffId, LocalDate day, WorkShiftTemplate template, String note,
                                     String status, String source) {
        return WorkSchedule.builder()
                .staffId(staffId).workDate(day).templateId(template.getTemplateId()).shiftName(template.getName())
                .startTime(template.getStartTime()).endTime(template.getEndTime())
                .status(status).source(source).note(blankToNull(note)).createdAt(now()).build();
    }

    private void requireNoOverlap(WorkSchedule schedule) {
        overlap(schedule).ifPresent(other -> {
            throw new ConflictException(String.format("Trùng giờ với %s (%s–%s) ngày %s đã %s", other.getShiftName(),
                    HOUR.format(other.getStartTime()), HOUR.format(other.getEndTime()), DAY.format(other.getWorkDate()),
                    WorkSchedule.APPROVED.equals(other.getStatus()) ? "được xếp" : "đăng ký chờ duyệt"));
        });
    }

    /** Another pending / approved shift of the same staff member that day whose hours overlap. */
    private Optional<WorkSchedule> overlap(WorkSchedule schedule) {
        return scheduleRepository.activeOf(schedule.getStaffId(), schedule.getWorkDate()).stream()
                .filter(other -> !Objects.equals(other.getScheduleId(), schedule.getScheduleId()))
                .filter(other -> other.getStartTime().isBefore(schedule.getEndTime()) && schedule.getStartTime().isBefore(other.getEndTime()))
                .findFirst();
    }

    private void requireNotPast(LocalDate day, LocalTime end) {
        if (!day.atTime(end).isAfter(now())) {
            throw new BadRequestException("Không xếp / đăng ký ca cho ngày giờ đã qua");
        }
    }

    private static void requireRange(LocalDate from, LocalDate to) {
        if (from == null || to == null || to.isBefore(from)) {
            throw new BadRequestException("Khoảng ngày không hợp lệ");
        }
        if (ChronoUnit.DAYS.between(from, to) > 62) {
            throw new BadRequestException("Xem tối đa 62 ngày một lần");
        }
    }

    private StaffProfile activeStaff(Integer staffId) {
        StaffProfile staff = staffProfileRepository.findById(staffId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy nhân viên #" + staffId));
        if (!Boolean.TRUE.equals(staff.getIsActive())) {
            throw new ConflictException(staff.getFullName() + " đã nghỉ việc");
        }
        return staff;
    }

    private WorkShiftTemplate activeTemplate(Integer templateId) {
        WorkShiftTemplate template = templateRepository.findById(templateId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy ca #" + templateId));
        if (!Boolean.TRUE.equals(template.getIsActive())) {
            throw new ConflictException(template.getName() + " đang tắt");
        }
        return template;
    }

    private WorkSchedule locked(Integer scheduleId) {
        return scheduleRepository.findForUpdate(scheduleId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy lịch #" + scheduleId));
    }

    private void notifyStaffMember(StaffProfile staff, String title, String content) {
        if (staff.getAccount() != null) {
            notificationService.notify(staff.getAccount().getAccountId(), NotificationType.SYSTEM, title, content, null, null);
        }
    }

    private static String describe(WorkSchedule schedule) {
        return schedule.getShiftName() + " " + DAY.format(schedule.getWorkDate()) + " (" + HOUR.format(schedule.getStartTime())
                + "–" + HOUR.format(schedule.getEndTime()) + ")";
    }

    List<ScheduleView> views(List<WorkSchedule> schedules) {
        Map<Integer, StaffProfile> staff = staffProfileRepository.findAllById(schedules.stream().map(WorkSchedule::getStaffId)
                .collect(Collectors.toSet())).stream().collect(Collectors.toMap(StaffProfile::getStaffId, Function.identity()));
        Map<Integer, String> deciders = accountDirectory.displayNames(schedules.stream().map(WorkSchedule::getDecidedByAccountId)
                .filter(Objects::nonNull).collect(Collectors.toSet()));
        return schedules.stream().map(schedule -> {
            StaffProfile member = staff.get(schedule.getStaffId());
            return new ScheduleView(schedule.getScheduleId(), schedule.getStaffId(), member == null ? null : member.getStaffCode(),
                    member == null ? "Nhân viên #" + schedule.getStaffId() : member.getFullName(), schedule.getWorkDate(),
                    schedule.getTemplateId(), schedule.getShiftName(), schedule.getStartTime(), schedule.getEndTime(),
                    schedule.getStatus(), STATUSES.get(schedule.getStatus()), schedule.getSource(), schedule.getNote(),
                    schedule.getDecidedByAccountId() == null ? null : deciders.get(schedule.getDecidedByAccountId()),
                    schedule.getCreatedAt());
        }).toList();
    }

    private static TemplateView view(WorkShiftTemplate template) {
        int minutes = (int) Duration.between(template.getStartTime(), template.getEndTime()).toMinutes();
        return new TemplateView(template.getTemplateId(), template.getName(), template.getStartTime(), template.getEndTime(),
                Boolean.TRUE.equals(template.getIsActive()), Math.round(minutes / 60f));
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
    }
}
