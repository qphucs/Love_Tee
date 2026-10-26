package com.lovetee.myaccount.controller;

import com.lovetee.common.apidoc.ApiDocGroups;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.myaccount.dto.OverviewDtos.OverviewView;
import com.lovetee.myaccount.service.MyOverviewService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** "Tổng quan" of "Tài khoản của tôi" (customer from the token). */
@Tag(name = ApiDocGroups.MY_ACCOUNT)
@RestController
@RequestMapping("/api/v1/me")
@RequiredArgsConstructor
public class MyOverviewController {

    private final MyOverviewService overviewService;
    private final SecurityUtils securityUtils;

    @Operation(summary = "Tổng quan tài khoản",
            description = "Một lần gọi cho trang Tổng quan: hồ sơ (email che bớt, ID LoveTee), ví, số đơn theo tab + 3 đơn gần nhất, cặp đôi, "
                    + "voucher còn dùng được / sắp hết hạn (7 ngày), thông báo chưa đọc, yêu cầu custom đang mở và tối đa 3 gợi ý.")
    @GetMapping("/overview")
    public ApiResponse<OverviewView> overview() {
        return ApiResponse.success(overviewService.overview(securityUtils.getCurrentCustomerId()));
    }
}
