package com.lovetee.dashboard;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@Tag(name = ApiDocGroups.ADMIN_MISC, description = ApiDocGroups.ADMIN_MISC_DESC)
@RestController @RequestMapping("/api/v1/admin")
public class AdminController {
    @Autowired
    private AdminService adminService;

    @Operation(summary = "Số liệu tổng quan",
            description = "Bản đơn giản: tổng đơn, doanh thu đã thanh toán, số khách, số sản phẩm. Dashboard đầy đủ làm ở giai đoạn 3.")
    @GetMapping("/dashboard/summary") public ApiResponse<Object> summary() { return ApiResponse.success(adminService.getDashboardSummary()); }
}

