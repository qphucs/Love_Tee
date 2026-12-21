package com.lovetee.schedule;

import jakarta.validation.constraints.*;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;

/** Requests and views of work schedules and timesheets. */
public final class ScheduleDtos {

    private ScheduleDtos() {
    }

    public record TemplateView(Integer templateId, String name, LocalTime startTime, LocalTime endTime, boolean active,
                               int hours) {
    }

    @Data
    public static class TemplateRequest {
        @NotBlank(message = "Vui lòng nhập tên ca")
        @Size(max = 50, message = "Tên ca tối đa 50 ký tự")
        private String name;
        @NotNull(message = "Vui lòng nhập giờ bắt đầu")
        private LocalTime startTime;
        @NotNull(message = "Vui lòng nhập giờ kết thúc")
        private LocalTime endTime;
        private Boolean active;
    }

    public record ScheduleView(Integer scheduleId, Integer staffId, String staffCode, String staffName, LocalDate workDate,
                               Integer templateId, String shiftName, LocalTime startTime, LocalTime endTime,
                               String status, String statusLabel, String source, String note, String decidedBy,
                               LocalDateTime createdAt) {
    }

    /** Admin places a staff member on a shift (approved at once). */
    @Data
    public static class AssignRequest {
        @NotNull(message = "Chọn nhân viên")
        private Integer staffId;
        @NotNull(message = "Chọn ngày")
        private LocalDate workDate;
        @NotNull(message = "Chọn ca")
        private Integer templateId;
        @Size(max = 255, message = "Ghi chú tối đa 255 ký tự")
        private String note;
    }

    @Data
    public static class CopyWeekRequest {
        /** Monday of the week copied. */
        @NotNull(message = "Chọn tuần gốc")
        private LocalDate fromMonday;
        /** Monday of the week filled. */
        @NotNull(message = "Chọn tuần cần xếp")
        private LocalDate toMonday;
    }

    public record CopyWeekResult(int created, int skipped, List<String> skippedReasons) {
    }

    /** What the "Mở ca" window shows: the approved schedule that can be opened now, or why none can. */
    public record OpenableView(boolean canOpen, String reason, ScheduleView schedule, List<ScheduleView> today) {
    }

    // ---------------------------------------------------------------- timesheet

    /**
     * One planned shift of the timesheet. workedMinutes = time of the sales shifts opened for it that falls inside the
     * planned hours (arriving late loses the late part, staying longer is not counted).
     */
    public record TimesheetDay(Integer scheduleId, LocalDate workDate, String shiftName, LocalTime startTime,
                               LocalTime endTime, LocalDateTime openedAt, LocalDateTime closedAt, int plannedMinutes,
                               int workedMinutes, int lateMinutes, int earlyMinutes, String state, String stateLabel,
                               BigDecimal workUnits, boolean forgotClose) {
    }

    public record AdjustmentView(Integer adjustmentId, LocalDate workDate, int minutes, String reason, String createdBy,
                                 LocalDateTime createdAt) {
    }

    /**
     * One staff member over the range. dueShifts / plannedToDateMinutes: shifts already started (not "Chưa tới");
     * workUnits ("ngày công"): each shift counts worked / planned, adjustments count minutes / 480.
     */
    public record TimesheetRow(Integer staffId, String staffCode, String staffName, BigDecimal hourlyWage,
                               int plannedMinutes, int workedMinutes, int adjustmentMinutes, int payableMinutes,
                               int lateCount, int earlyCount, int absentCount, BigDecimal pay,
                               List<TimesheetDay> days, List<AdjustmentView> adjustments,
                               int scheduledShifts, int dueShifts, int workedShifts, int upcomingShifts,
                               int plannedToDateMinutes, int lateMinutes, int earlyMinutes, int forgotCloseCount,
                               BigDecimal workUnits) {
    }

    public record Timesheet(LocalDate from, LocalDate to, List<TimesheetRow> rows, int payableMinutes, BigDecimal totalPay,
                            BigDecimal workUnits) {
    }

    /** Hourly wage set from the timesheet; null clears it ("Chưa đặt"). */
    public record HourlyWageRequest(
            @jakarta.validation.constraints.PositiveOrZero(message = "Lương / giờ không được âm")
            @Max(value = 10_000_000, message = "Lương / giờ tối đa 10.000.000 ₫")
            BigDecimal hourlyWage) {
    }

    @Data
    public static class AdjustmentRequest {
        @NotNull(message = "Chọn nhân viên")
        private Integer staffId;
        @NotNull(message = "Chọn ngày")
        private LocalDate workDate;
        @NotNull(message = "Nhập số phút cộng / trừ")
        @Min(value = -1440, message = "Trừ tối đa 1440 phút")
        @Max(value = 1440, message = "Cộng tối đa 1440 phút")
        private Integer minutes;
        @NotBlank(message = "Vui lòng ghi lý do chỉnh công")
        @Size(max = 255, message = "Lý do tối đa 255 ký tự")
        private String reason;
    }
}
