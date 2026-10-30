package com.lovetee.dashboard;

import com.lovetee.common.apidoc.ApiDocGroups;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.dashboard.DashboardDtos.Overview;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Admin dashboard: real figures of the one shop (online orders and counter sales). */
@Tag(name = ApiDocGroups.ADMIN_MISC, description = ApiDocGroups.ADMIN_MISC_DESC)
@RestController
@RequestMapping("/api/v1/admin/dashboard")
@RequiredArgsConstructor
public class DashboardController {

    private final DashboardService dashboardService;

    @Operation(summary = "Số liệu tổng quan",
            description = "range: 7d (mặc định) | 30d | 12m. Doanh thu = đơn hoàn thành + đã thanh toán (online và tại quầy), "
                    + "tính theo ngày hoàn thành; "
                    + "số đơn không tính đơn huỷ / hoàn tiền; so sánh với kỳ liền trước cùng độ dài. Kèm doanh thu theo "
                    + "ngày / tháng, đơn online theo trạng thái, sản phẩm bán chạy, SKU sắp hết (theo số có thể bán), "
                    + "voucher dùng nhiều và đơn mới nhất.")
    @GetMapping
    public ApiResponse<Overview> overview(@RequestParam(required = false) String range) {
        return ApiResponse.success(dashboardService.overview(range));
    }
}
