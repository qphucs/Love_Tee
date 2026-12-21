package com.lovetee.schedule;

import com.lovetee.common.apidoc.ApiDocGroups;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.schedule.ScheduleDtos.*;
import com.lovetee.staff.StaffAccessService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

/** The signed-in seller's own schedule: see it, ask for shifts, and what the "Mở ca" window may open now. */
@Tag(name = ApiDocGroups.POS, description = ApiDocGroups.POS_DESC)
@RestController
@RequestMapping("/api/v1/staff/schedules")
@RequiredArgsConstructor
public class StaffScheduleController {

    private final WorkScheduleService scheduleService;
    private final StaffAccessService staffAccessService;
    private final SecurityUtils securityUtils;

    private Integer staffId() {
        return staffAccessService.sellerOf(securityUtils.getCurrentUser()).staffId();
    }

    @Operation(summary = "Lịch làm của tôi", description = "from / to (tối đa 62 ngày), mọi trạng thái.")
    @GetMapping("/mine")
    public ApiResponse<List<ScheduleView>> mine(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return ApiResponse.success(scheduleService.search(from, to, staffId(), null));
    }

    @Operation(summary = "Ca có thể mở bây giờ",
            description = "Nhân viên chỉ mở ca bán hàng trong ca đã duyệt hôm nay (từ 15 phút trước giờ bắt đầu); kèm lý do khi chưa mở được.")
    @GetMapping("/openable")
    public ApiResponse<OpenableView> openable() {
        return ApiResponse.success(scheduleService.openable(staffId()));
    }
}
