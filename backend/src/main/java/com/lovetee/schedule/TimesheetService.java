package com.lovetee.schedule;

import com.lovetee.account.service.AccountDirectory;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.pos.entity.PosShift;
import com.lovetee.pos.repository.PosShiftRepository;
import com.lovetee.schedule.ScheduleDtos.*;
import com.lovetee.staff.StaffProfile;
import com.lovetee.staff.StaffProfileRepository;
import lombok.RequiredArgsConstructor;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Timesheet ("bảng công") of approved schedules:
 * <ul>
 *   <li>worked = the time of the sales shifts opened for the schedule that falls inside its planned hours: arriving
 *       late loses the late part, staying longer is not paid (the admin adds it by an adjustment, with a reason);</li>
 *   <li>late = first opening after the planned start; early = last closing before the planned end;</li>
 *   <li>absent = no sales shift opened for a schedule that has ended;</li>
 *   <li>pay = (worked + adjustments) / 60 × hourly wage, rounded to the đồng;</li>
 *   <li>ngày công = worked / planned of each shift (a full shift = 1) + adjustments / 480 minutes;</li>
 *   <li>forgot to close = the sales shift was closed (or is still open) more than 2 hours after the planned end.</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class TimesheetService {

    static final Map<String, String> STATES = Map.ofEntries(
            Map.entry("upcoming", "Chưa tới"), Map.entry("working", "Đang làm"), Map.entry("ok", "Đủ công"),
            Map.entry("late", "Đi muộn"), Map.entry("early", "Về sớm"), Map.entry("late_early", "Đi muộn, về sớm"),
            Map.entry("absent", "Vắng"));

    private final WorkScheduleRepository scheduleRepository;
    private final TimesheetAdjustmentRepository adjustmentRepository;
    private final PosShiftRepository shiftRepository;
    private final StaffProfileRepository staffProfileRepository;
    private final AccountDirectory accountDirectory;
    private final Clock clock;

    /** A standard day (8 hours): turns adjustment minutes into ngày công. */
    static final int STANDARD_DAY_MINUTES = 480;
    static final int FORGOT_CLOSE_AFTER_MINUTES = 120;

    public Timesheet timesheet(LocalDate from, LocalDate to, Integer staffId) {
        if (from == null || to == null || to.isBefore(from) || ChronoUnit.DAYS.between(from, to) > 62) {
            throw new BadRequestException("Khoảng ngày không hợp lệ (tối đa 62 ngày)");
        }
        LocalDateTime now = LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
        List<WorkSchedule> schedules = scheduleRepository.search(from, to, staffId, WorkSchedule.APPROVED);
        Map<Integer, List<PosShift>> shiftsBySchedule = schedules.isEmpty() ? Map.of()
                : shiftRepository.findByScheduleIdIn(schedules.stream().map(WorkSchedule::getScheduleId).toList()).stream()
                .collect(Collectors.groupingBy(PosShift::getScheduleId));
        List<TimesheetAdjustment> adjustments = adjustmentRepository.findByWorkDateBetweenOrderByWorkDateAscAdjustmentIdAsc(from, to)
                .stream().filter(item -> staffId == null || item.getStaffId().equals(staffId)).toList();
        Map<Integer, String> authors = accountDirectory.displayNames(adjustments.stream()
                .map(TimesheetAdjustment::getCreatedByAccountId).collect(Collectors.toSet()));

        Set<Integer> staffIds = new TreeSet<>();
        schedules.forEach(schedule -> staffIds.add(schedule.getStaffId()));
        adjustments.forEach(item -> staffIds.add(item.getStaffId()));
        Map<Integer, StaffProfile> staff = new HashMap<>();
        staffProfileRepository.findAllById(staffIds).forEach(profile -> staff.put(profile.getStaffId(), profile));

        List<TimesheetRow> rows = new ArrayList<>();
        for (Integer id : staffIds) {
            StaffProfile profile = staff.get(id);
            List<TimesheetDay> days = schedules.stream().filter(schedule -> schedule.getStaffId().equals(id))
                    .map(schedule -> day(schedule, shiftsBySchedule.getOrDefault(schedule.getScheduleId(), List.of()), now))
                    .toList();
            List<AdjustmentView> adjusted = adjustments.stream().filter(item -> item.getStaffId().equals(id))
                    .map(item -> new AdjustmentView(item.getAdjustmentId(), item.getWorkDate(), item.getMinutes(), item.getReason(),
                            authors.get(item.getCreatedByAccountId()), item.getCreatedAt())).toList();
            int planned = days.stream().mapToInt(TimesheetDay::plannedMinutes).sum();
            int worked = days.stream().mapToInt(TimesheetDay::workedMinutes).sum();
            int adjustment = adjusted.stream().mapToInt(AdjustmentView::minutes).sum();
            int payable = Math.max(0, worked + adjustment);
            BigDecimal wage = profile == null ? null : profile.getHourlyWage();
            List<TimesheetDay> due = days.stream().filter(d -> !"upcoming".equals(d.state())).toList();
            BigDecimal units = due.stream().map(TimesheetDay::workUnits).reduce(BigDecimal.ZERO, BigDecimal::add)
                    .add(BigDecimal.valueOf(adjustment).divide(BigDecimal.valueOf(STANDARD_DAY_MINUTES), 2, RoundingMode.HALF_UP))
                    .max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
            rows.add(new TimesheetRow(id, profile == null ? null : profile.getStaffCode(),
                    profile == null ? "Nhân viên #" + id : profile.getFullName(), wage, planned, worked, adjustment, payable,
                    (int) days.stream().filter(d -> d.lateMinutes() > 0).count(),
                    (int) days.stream().filter(d -> d.earlyMinutes() > 0).count(),
                    (int) days.stream().filter(d -> "absent".equals(d.state())).count(),
                    pay(payable, wage), days, adjusted,
                    days.size(), due.size(), (int) due.stream().filter(d -> d.openedAt() != null).count(),
                    days.size() - due.size(), due.stream().mapToInt(TimesheetDay::plannedMinutes).sum(),
                    days.stream().mapToInt(TimesheetDay::lateMinutes).sum(),
                    days.stream().mapToInt(TimesheetDay::earlyMinutes).sum(),
                    (int) days.stream().filter(TimesheetDay::forgotClose).count(), units));
        }
        rows.sort(Comparator.comparing(TimesheetRow::staffName));
        return new Timesheet(from, to, rows, rows.stream().mapToInt(TimesheetRow::payableMinutes).sum(),
                rows.stream().map(TimesheetRow::pay).reduce(BigDecimal.ZERO, BigDecimal::add),
                rows.stream().map(TimesheetRow::workUnits).reduce(BigDecimal.ZERO, BigDecimal::add));
    }

    /** One planned shift against the sales shifts opened for it. */
    static TimesheetDay day(WorkSchedule schedule, List<PosShift> shifts, LocalDateTime now) {
        LocalDateTime start = schedule.startsAt();
        LocalDateTime end = schedule.endsAt();
        int planned = (int) Duration.between(start, end).toMinutes();
        if (shifts.isEmpty()) {
            String state = now.isBefore(end) ? "upcoming" : "absent";
            return new TimesheetDay(schedule.getScheduleId(), schedule.getWorkDate(), schedule.getShiftName(),
                    schedule.getStartTime(), schedule.getEndTime(), null, null, planned, 0, 0, 0, state, STATES.get(state),
                    BigDecimal.ZERO, false);
        }
        long worked = 0;
        LocalDateTime firstOpen = null;
        LocalDateTime lastClose = null;
        boolean stillOpen = false;
        boolean forgotClose = false;
        LocalDateTime closeDeadline = end.plusMinutes(FORGOT_CLOSE_AFTER_MINUTES);
        for (PosShift shift : shifts) {
            forgotClose |= shift.getClosedAt() == null ? now.isAfter(closeDeadline) : shift.getClosedAt().isAfter(closeDeadline);
            LocalDateTime opened = shift.getOpenedAt();
            LocalDateTime closed = shift.getClosedAt() == null ? now : shift.getClosedAt();
            stillOpen |= shift.getClosedAt() == null;
            LocalDateTime from = opened.isAfter(start) ? opened : start;
            LocalDateTime to = closed.isBefore(end) ? closed : end;
            if (to.isAfter(from)) {
                worked += Duration.between(from, to).toMinutes();
            }
            firstOpen = firstOpen == null || opened.isBefore(firstOpen) ? opened : firstOpen;
            if (shift.getClosedAt() != null) {
                lastClose = lastClose == null || shift.getClosedAt().isAfter(lastClose) ? shift.getClosedAt() : lastClose;
            }
        }
        int late = firstOpen.isAfter(start) ? (int) Duration.between(start, firstOpen).toMinutes() : 0;
        int early = !stillOpen && lastClose != null && lastClose.isBefore(end) ? (int) Duration.between(lastClose, end).toMinutes() : 0;
        String state = stillOpen && now.isBefore(end) ? "working"
                : late > 0 && early > 0 ? "late_early" : late > 0 ? "late" : early > 0 ? "early" : "ok";
        int counted = (int) Math.min(worked, planned);
        BigDecimal units = planned <= 0 ? BigDecimal.ZERO
                : BigDecimal.valueOf(counted).divide(BigDecimal.valueOf(planned), 2, RoundingMode.HALF_UP);
        return new TimesheetDay(schedule.getScheduleId(), schedule.getWorkDate(), schedule.getShiftName(),
                schedule.getStartTime(), schedule.getEndTime(), firstOpen, stillOpen ? null : lastClose, planned,
                counted, late, early, state, STATES.get(state), units, forgotClose);
    }

    static BigDecimal pay(int minutes, BigDecimal hourlyWage) {
        if (hourlyWage == null || minutes <= 0) {
            return BigDecimal.ZERO;
        }
        return hourlyWage.multiply(BigDecimal.valueOf(minutes)).divide(BigDecimal.valueOf(60), 0, RoundingMode.HALF_UP);
    }

    // ---------------------------------------------------------------- export

    public byte[] export(LocalDate from, LocalDate to, Integer staffId) {
        Timesheet sheet = timesheet(from, to, staffId);
        DateTimeFormatter day = DateTimeFormatter.ofPattern("dd/MM/yyyy");
        DateTimeFormatter time = DateTimeFormatter.ofPattern("HH:mm");
        try (Workbook workbook = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            CellStyle bold = workbook.createCellStyle();
            Font font = workbook.createFont();
            font.setBold(true);
            bold.setFont(font);

            Sheet summary = workbook.createSheet("Tổng hợp");
            row(summary, 0, bold, "Bảng công " + day.format(from) + " – " + day.format(to));
            row(summary, 2, bold, "Mã NV", "Nhân viên", "Ca đã làm", "Ca đã xếp (đến nay)", "Ngày công", "Giờ xếp (đến nay)",
                    "Giờ làm", "Cộng/trừ (phút)", "Giờ tính lương", "Đi muộn (lần)", "Về sớm (lần)", "Vắng", "Lương/giờ", "Thành tiền");
            int r = 3;
            for (TimesheetRow item : sheet.rows()) {
                row(summary, r++, null, item.staffCode(), item.staffName(), item.workedShifts(), item.dueShifts(), item.workUnits(),
                        hours(item.plannedToDateMinutes()), hours(item.workedMinutes()), item.adjustmentMinutes(),
                        hours(item.payableMinutes()), item.lateCount(), item.earlyCount(), item.absentCount(),
                        item.hourlyWage() == null ? "Chưa đặt" : item.hourlyWage(), item.pay());
            }
            row(summary, r + 1, bold, "", "Tổng", "", "", sheet.workUnits(), "", "", "", hours(sheet.payableMinutes()),
                    "", "", "", "", sheet.totalPay());

            Sheet detail = workbook.createSheet("Chi tiết");
            row(detail, 0, bold, "Nhân viên", "Ngày", "Ca", "Giờ ca", "Mở ca", "Đóng ca", "Giờ công", "Đi muộn (phút)",
                    "Về sớm (phút)", "Công", "Tình trạng");
            r = 1;
            for (TimesheetRow item : sheet.rows()) {
                for (TimesheetDay d : item.days()) {
                    row(detail, r++, null, item.staffName(), day.format(d.workDate()), d.shiftName(),
                            time.format(d.startTime()) + "–" + time.format(d.endTime()),
                            d.openedAt() == null ? "" : d.openedAt().format(DateTimeFormatter.ofPattern("dd/MM HH:mm")),
                            d.closedAt() == null ? "" : d.closedAt().format(DateTimeFormatter.ofPattern("dd/MM HH:mm")),
                            hours(d.workedMinutes()), d.lateMinutes(), d.earlyMinutes(), d.workUnits(),
                            d.stateLabel() + (d.forgotClose() ? " · Quên chốt ca" : ""));
                }
                for (AdjustmentView a : item.adjustments()) {
                    row(detail, r++, null, item.staffName(), day.format(a.workDate()), "Chỉnh công", "", "", "",
                            (a.minutes() > 0 ? "+" : "-") + hours(Math.abs(a.minutes())), "", "", "", a.reason());
                }
            }
            for (Sheet sheetOf : List.of(summary, detail)) {
                for (int c = 0; c < 14; c++) {
                    sheetOf.autoSizeColumn(c);
                }
            }
            workbook.write(out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new IllegalStateException("Không xuất được bảng công", e);
        }
    }

    private static String hours(int minutes) {
        return String.format("%d:%02d", minutes / 60, Math.abs(minutes % 60));
    }

    private static void row(Sheet sheet, int index, CellStyle style, Object... values) {
        Row row = sheet.createRow(index);
        for (int i = 0; i < values.length; i++) {
            Cell cell = row.createCell(i);
            Object value = values[i];
            if (value instanceof Number number) {
                cell.setCellValue(number.doubleValue());
            } else {
                cell.setCellValue(value == null ? "" : value.toString());
            }
            if (style != null) {
                cell.setCellStyle(style);
            }
        }
    }

    // ---------------------------------------------------------------- adjustments and wage

    /** Hourly wage from the timesheet (null = "Chưa đặt"); the pay of the timesheet uses it right away. */
    @Transactional
    public BigDecimal setHourlyWage(Integer staffId, BigDecimal hourlyWage) {
        StaffProfile staff = staffProfileRepository.findById(staffId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy nhân viên #" + staffId));
        staff.setHourlyWage(hourlyWage);
        staffProfileRepository.save(staff);
        return staff.getHourlyWage();
    }

    /** Removes an adjustment typed by mistake. */
    @Transactional
    public void deleteAdjustment(Integer adjustmentId) {
        TimesheetAdjustment adjustment = adjustmentRepository.findById(adjustmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy lần chỉnh công #" + adjustmentId));
        adjustmentRepository.delete(adjustment);
    }

    @Transactional
    public AdjustmentView adjust(Integer adminAccountId, AdjustmentRequest request) {
        StaffProfile staff = staffProfileRepository.findById(request.getStaffId())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy nhân viên #" + request.getStaffId()));
        if (request.getMinutes() == 0) {
            throw new BadRequestException("Số phút cộng / trừ phải khác 0");
        }
        if (request.getWorkDate().isAfter(LocalDate.now(clock))) {
            throw new BadRequestException("Không chỉnh công cho ngày chưa tới");
        }
        TimesheetAdjustment saved = adjustmentRepository.save(TimesheetAdjustment.builder()
                .staffId(staff.getStaffId())
                .workDate(request.getWorkDate())
                .minutes(request.getMinutes())
                .reason(request.getReason().trim())
                .createdByAccountId(adminAccountId)
                .createdAt(LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS))
                .build());
        return new AdjustmentView(saved.getAdjustmentId(), saved.getWorkDate(), saved.getMinutes(), saved.getReason(),
                accountDirectory.displayNames(List.of(adminAccountId)).get(adminAccountId), saved.getCreatedAt());
    }
}
