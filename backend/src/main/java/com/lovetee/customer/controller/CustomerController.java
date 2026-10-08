package com.lovetee.customer.controller;

import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.customer.dto.CustomerDtos.*;
import com.lovetee.customer.service.CustomerManagementService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

/**
 * Customers for the store team (/staff/customers: staff and admin) and the admin (/admin/customers). Same service;
 * locking a customer is only at /admin/customers/{id}/status ({@link AdminCustomerController}).
 */
@RestController
@RequestMapping({"/api/v1/staff/customers", "/api/v1/admin/customers"})
@RequiredArgsConstructor
public class CustomerController {

    private final CustomerManagementService customerService;
    private final SecurityUtils securityUtils;

    /** keyword: name, phone or customer code. */
    @GetMapping
    public ApiResponse<PageResponse<CustomerSummary>> getCustomers(@RequestParam(required = false) String keyword,
                                                                   @RequestParam(defaultValue = "0") int page,
                                                                   @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.success(customerService.search(securityUtils.getCurrentUser(), keyword, page, size));
    }

    @GetMapping("/{customerId}")
    public ApiResponse<CustomerDetail> getCustomer(@PathVariable Long customerId) {
        return ApiResponse.success(customerService.detail(securityUtils.getCurrentUser(), customerId));
    }

    @PostMapping
    public ApiResponse<CustomerSummary> createCustomer(@Valid @RequestBody CreateRequest request) {
        return new ApiResponse<>(true, "Đã tạo khách hàng", customerService.create(securityUtils.getCurrentUser(), request));
    }

    @PutMapping("/{customerId}")
    public ApiResponse<CustomerSummary> updateCustomer(@PathVariable Long customerId, @Valid @RequestBody UpdateRequest request) {
        return new ApiResponse<>(true, "Đã cập nhật khách hàng",
                customerService.update(securityUtils.getCurrentUser(), customerId, request));
    }
}
