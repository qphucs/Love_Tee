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
 * Customers for the store team (/staff/customers: staff and admin) and the admin (/admin/customers). Same service:
 * staff change name and phone only and see their store's scope; locking a customer is only at
 * /admin/customers/{id}/status ({@link AdminCustomerController}). No DELETE.
 */
@RestController
@RequestMapping({"/api/v1/staff/customers", "/api/v1/admin/customers"})
@RequiredArgsConstructor
public class CustomerController {

    private final CustomerManagementService customerService;
    private final SecurityUtils securityUtils;

    /**
     * keyword: code, name, phone or email; status: active | blocked; type: online | counter;
     * sort: code | name | createdAt | orders | spent | points with ,asc / ,desc. Paging: page (zero-based), size.
     */
    @GetMapping
    public ApiResponse<PageResponse<CustomerSummary>> getCustomers(@RequestParam(required = false) String keyword,
                                                                   @RequestParam(required = false) String status,
                                                                   @RequestParam(required = false) String type,
                                                                   @RequestParam(required = false) String sort,
                                                                   @RequestParam(defaultValue = "0") int page,
                                                                   @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(customerService.search(securityUtils.getCurrentUser(), keyword, status, type, sort, page, size));
    }

    @GetMapping("/{customerId}")
    public ApiResponse<CustomerDetail> getCustomer(@PathVariable Long customerId) {
        return ApiResponse.success(customerService.detail(securityUtils.getCurrentUser(), customerId));
    }

    @GetMapping("/{customerId}/invoices")
    public ApiResponse<PageResponse<CustomerInvoice>> getInvoices(@PathVariable Long customerId,
                                                                  @RequestParam(defaultValue = "0") int page,
                                                                  @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(customerService.invoices(securityUtils.getCurrentUser(), customerId, page, size));
    }

    @PostMapping
    public ApiResponse<CustomerSummary> createCustomer(@Valid @RequestBody CreateRequest request) {
        CustomerSummary customer = customerService.create(securityUtils.getCurrentUser(), request);
        return new ApiResponse<>(true, "Đã tạo khách hàng " + customer.customerCode(), customer);
    }

    @PutMapping("/{customerId}")
    public ApiResponse<CustomerSummary> updateCustomer(@PathVariable Long customerId, @Valid @RequestBody UpdateRequest request) {
        return new ApiResponse<>(true, "Đã cập nhật khách hàng",
                customerService.update(securityUtils.getCurrentUser(), customerId, request));
    }
}
