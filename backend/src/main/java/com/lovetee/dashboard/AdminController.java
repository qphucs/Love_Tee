package com.lovetee.dashboard;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;
import com.lovetee.common.response.ApiResponse;

@RestController @RequestMapping("/api/v1/admin")
public class AdminController {
    @Autowired
    private AdminService adminService;

    @GetMapping("/dashboard/summary") public ApiResponse<Object> summary() { return ApiResponse.success(adminService.getDashboardSummary()); }
    @GetMapping("/customers") public ApiResponse<Object> getCustomers() { return ApiResponse.success(null); }
    @GetMapping("/milestones") public ApiResponse<Object> getMilestones() { return ApiResponse.success(null); }
}

