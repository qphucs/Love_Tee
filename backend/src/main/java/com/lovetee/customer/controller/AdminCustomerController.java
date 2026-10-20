package com.lovetee.customer.controller;

import com.lovetee.common.response.ApiResponse;
import com.lovetee.customer.dto.CustomerDtos.CustomerSummary;
import com.lovetee.customer.dto.CustomerDtos.StatusRequest;
import com.lovetee.customer.service.CustomerManagementService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/** Admin only: lock / unlock a customer (staff cannot; the customer profile of an admin account cannot be locked). */
@Tag(name = ApiDocGroups.CUSTOMER, description = ApiDocGroups.CUSTOMER_DESC)
@RestController
@RequestMapping("/api/v1/admin/customers")
@RequiredArgsConstructor
public class AdminCustomerController {

    private final CustomerManagementService customerService;

    @Operation(summary = "Khoá / mở khoá khách hàng",
            description = "Chỉ admin. Đồng bộ trạng thái tài khoản: khách bị khoá không đăng nhập được.")
    @PutMapping("/{customerId}/status")
    public ApiResponse<CustomerSummary> updateStatus(@PathVariable Long customerId, @Valid @RequestBody StatusRequest request) {
        CustomerSummary customer = customerService.setStatus(customerId, request.getStatus());
        return new ApiResponse<>(true, "blocked".equals(customer.status()) ? "Đã khóa khách hàng" : "Đã mở khóa khách hàng",
                customer);
    }
}
