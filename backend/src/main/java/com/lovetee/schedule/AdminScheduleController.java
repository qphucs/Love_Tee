package com.lovetee.schedule;

import com.lovetee.common.apidoc.ApiDocGroups;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.schedule.ScheduleDtos.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@Tag(name = ApiDocGroups.ADMIN_SCHEDULE, description = ApiDocGroups.ADMIN_SCHEDULE_DESC)
@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
public class AdminScheduleController {

    private final WorkScheduleService scheduleService;
    private final TimesheetService timesheetService;
    private final SecurityUtils securityUtils;

    @Operation(summary = "Danh sách ca mẫu", description = "Cả ca đang tắt.")
    @GetMapping("/shift-templates")
    public ApiResponse<List<TemplateView>> templates() {
        return ApiResponse.success(scheduleService.templates(false));
    }

    @Operation(summary = "Thêm ca mẫu", description = "Giờ kết thúc sau giờ bắt đầu (ca không qua đêm).")
    @PostMapping("/shift-templates")
    public ApiResponse<TemplateView> createTemplate(@Valid @RequestBody TemplateRequest request) {
        return ApiResponse.success(scheduleService.saveTemplate(null, request));
    }

    @Operation(summary = "Sửa ca mẫu", description = "Lịch đã xếp giữ nguyên giờ cũ; ca tắt thì không xếp mới được.")
    @PutMapping("/shift-templates/{templateId}")
    public ApiResponse<TemplateView> updateTemplate(@PathVariable Integer templateId, @Valid @RequestBody TemplateRequest request) {
        return ApiResponse.success(scheduleService.saveTemplate(templateId, request));
    }

    @Operation(summary = "Lịch làm theo khoảng ngày",
            description = "from / to (tối đa 62 ngày); staffId, status (pending | approved | rejected | cancelled) để lọc.")
    @GetMapping("/schedules")
    public ApiResponse<List<ScheduleView>> schedules(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) Integer staffId,
            @RequestParam(required = false) String status) {
        return ApiResponse.success(scheduleService.search(from, to, staffId, status));
    }

    @Operation(summary = "Ca nhân viên đăng ký chờ duyệt", description = "Mọi yêu cầu đang chờ, ngày gần nhất trước.")
    @GetMapping("/schedules/requests")
    public ApiResponse<List<ScheduleView>> requests() {
        return ApiResponse.success(scheduleService.pending());
    }

    @Operation(summary = "Xếp ca cho nhân viên", description = "Duyệt ngay. Không trùng giờ với ca khác của người đó trong ngày, không xếp ngày đã qua.")
    @PostMapping("/schedules")
    public ApiResponse<ScheduleView> assign(@Valid @RequestBody AssignRequest request) {
        return ApiResponse.success(scheduleService.assign(securityUtils.getCurrentAccountId(), request));
    }

    @Operation(summary = "Bỏ ca khỏi lịch", description = "Không bỏ được ca nhân viên đã mở ca bán hàng.")
    @DeleteMapping("/schedules/{scheduleId}")
    public ApiResponse<ScheduleView> remove(@PathVariable Integer scheduleId) {
        return ApiResponse.success(scheduleService.remove(securityUtils.getCurrentAccountId(), scheduleId));
    }

    @Operation(summary = "Duyệt ca nhân viên đăng ký")
    @PutMapping("/schedules/{scheduleId}/approve")
    public ApiResponse<ScheduleView> approve(@PathVariable Integer scheduleId, @Valid @RequestBody(required = false) DecideRequest request) {
        return ApiResponse.success(scheduleService.decide(securityUtils.getCurrentAccountId(), scheduleId, true,
                request == null ? null : request.getNote()));
    }

    @Operation(summary = "Từ chối ca nhân viên đăng ký", description = "Bắt buộc ghi lý do, nhân viên nhận thông báo.")
    @PutMapping("/schedules/{scheduleId}/reject")
    public ApiResponse<ScheduleView> reject(@PathVariable Integer scheduleId, @Valid @RequestBody DecideRequest request) {
        return ApiResponse.success(scheduleService.decide(securityUtils.getCurrentAccountId(), scheduleId, false, request.getNote()));
    }

    @Operation(summary = "Sao chép lịch tuần", description = "Các ca đã duyệt của tuần gốc sang tuần mới (thứ Hai → thứ Hai); bỏ qua ca trùng, ngày đã qua, nhân viên đã nghỉ.")
    @PostMapping("/schedules/copy-week")
    public ApiResponse<CopyWeekResult> copyWeek(@Valid @RequestBody CopyWeekRequest request) {
        return ApiResponse.success(scheduleService.copyWeek(securityUtils.getCurrentAccountId(), request));
    }

    @Operation(summary = "Bảng công", description = "Từng ca đã duyệt: giờ mở / đóng ca, đi muộn, về sớm, vắng, giờ công; tổng giờ và lương theo giờ.")
    @GetMapping("/timesheets")
    public ApiResponse<Timesheet> timesheet(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) Integer staffId) {
        return ApiResponse.success(timesheetService.timesheet(from, to, staffId));
    }

    @Operation(summary = "Xuất Excel bảng công", description = "2 trang: tổng hợp và chi tiết từng ca.")
    @GetMapping("/timesheets/export")
    public ResponseEntity<byte[]> exportTimesheet(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) Integer staffId) {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"bang-cong-" + from + "-" + to + ".xlsx\"")
                .contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                .body(timesheetService.export(from, to, staffId));
    }

    @Operation(summary = "Chỉnh công", description = "Cộng (+) hoặc trừ (−) số phút của một ngày, bắt buộc ghi lý do.")
    @PostMapping("/timesheets/adjustments")
    public ApiResponse<AdjustmentView> adjust(@Valid @RequestBody AdjustmentRequest request) {
        return ApiResponse.success(timesheetService.adjust(securityUtils.getCurrentAccountId(), request));
    }
}
