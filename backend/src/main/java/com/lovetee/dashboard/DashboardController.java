package com.lovetee.dashboard;

import com.lovetee.common.apidoc.ApiDocGroups;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.dashboard.DashboardDtos.ExcelReport;
import com.lovetee.dashboard.DashboardDtos.Overview;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;

/** Admin dashboard: real figures of the one shop (online orders and counter sales). */
@Tag(name = ApiDocGroups.ADMIN_MISC, description = ApiDocGroups.ADMIN_MISC_DESC)
@RestController
@RequestMapping("/api/v1/admin/dashboard")
@RequiredArgsConstructor
public class DashboardController {

    private final DashboardService dashboardService;

    @Operation(summary = "Số liệu tổng quan",
            description = "range: 7d (mặc định) | 30d | 12m | custom (kèm from, to dạng yyyy-MM-dd, tối đa 366 ngày, không sau hôm nay); channel: all (mặc định) | online | pos. Doanh thu = đơn hoàn thành + đã thanh toán, "
                    + "tính theo ngày hoàn thành; "
                    + "số đơn không tính đơn huỷ / hoàn tiền; so sánh với kỳ liền trước cùng độ dài. Kèm doanh thu theo "
                    + "ngày / tháng, đơn online theo trạng thái, sản phẩm bán chạy, SKU sắp hết (theo số có thể bán), "
                    + "voucher dùng nhiều và đơn mới nhất.")
    @GetMapping
    public ApiResponse<Overview> overview(@RequestParam(required = false) String range,
                                          @RequestParam(required = false) String channel,
                                          @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                          @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return ApiResponse.success(dashboardService.overview(range, channel, from, to));
    }

    @Operation(summary = "Xuất Excel báo cáo doanh thu",
            description = "range: 7d (mặc định) | 30d | 12m | custom (kèm from, to dạng yyyy-MM-dd, tối đa 366 ngày, không sau hôm nay); channel: all (mặc định) | online | pos. File .xlsx 4 sheet: Tổng quan, Doanh thu theo kỳ, "
                    + "Hoá đơn ghi nhận doanh thu (cột Tổng tiền cộng lại đúng bằng doanh thu, để đối soát), Sản phẩm bán chạy.")
    @GetMapping("/export")
    public ResponseEntity<byte[]> export(@RequestParam(required = false) String range,
                                         @RequestParam(required = false) String channel,
                                         @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                         @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        ExcelReport report = dashboardService.exportExcel(range, channel, from, to);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + report.fileName() + "\"")
                .contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                .body(report.content());
    }
}
