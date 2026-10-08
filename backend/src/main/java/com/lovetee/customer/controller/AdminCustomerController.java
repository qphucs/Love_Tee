package com.lovetee.customer.controller;

import com.lovetee.common.response.ApiResponse;
import com.lovetee.customer.dto.CustomerDtos.CustomerSummary;
import com.lovetee.customer.dto.CustomerDtos.StatusRequest;
import com.lovetee.customer.service.CustomerManagementService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

/** Admin only: lock / unlock a customer (store staff cannot). */
@RestController
@RequestMapping("/api/v1/admin/customers")
@RequiredArgsConstructor
public class AdminCustomerController {

    private final CustomerManagementService customerService;

    @PutMapping("/{customerId}/status")
    public ApiResponse<CustomerSummary> updateStatus(@PathVariable Long customerId, @Valid @RequestBody StatusRequest request) {
        CustomerSummary customer = customerService.setStatus(customerId, request.getStatus());
        return new ApiResponse<>(true, "blocked".equals(customer.status()) ? "Đã khóa khách hàng" : "Đã mở khóa khách hàng",
                customer);
    }
}
