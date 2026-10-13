package com.lovetee.customer.controller;

import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.customer.dto.CustomerDtos.*;
import com.lovetee.customer.service.CustomerManagementService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/**
 * Customers for the store team (/staff/customers: staff and admin) and the admin (/admin/customers). Same service:
 * staff change name and phone only and see their store's scope; locking a customer is only at
 * /admin/customers/{id}/status ({@link AdminCustomerController}). No DELETE.
 */
@Tag(name = ApiDocGroups.CUSTOMER, description = ApiDocGroups.CUSTOMER_DESC)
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
    @Operation(summary = "Danh sách khách hàng",
            description = "keyword: mã, tên, SĐT, email; status: active | blocked; type: online | counter; sort: code | name | createdAt | orders | spent | points, kèm ,asc hoặc ,desc.")
    @GetMapping
    public ApiResponse<PageResponse<CustomerSummary>> getCustomers(@RequestParam(required = false) String keyword,
                                                                   @RequestParam(required = false) String status,
                                                                   @RequestParam(required = false) String type,
                                                                   @RequestParam(required = false) String sort,
                                                                   @RequestParam(defaultValue = "0") int page,
                                                                   @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(customerService.search(securityUtils.getCurrentUser(), keyword, status, type, sort, page, size));
    }

    @Operation(summary = "Chi tiết khách hàng",
            description = "Thông tin, địa chỉ, voucher còn dùng được, cặp đôi.")
    @GetMapping("/{customerId}")
    public ApiResponse<CustomerDetail> getCustomer(@PathVariable Long customerId) {
        return ApiResponse.success(customerService.detail(securityUtils.getCurrentUser(), customerId));
    }

    @Operation(summary = "Hoá đơn của khách",
            description = "Phân trang, mới nhất trước (nhân viên: trong phạm vi cửa hàng mình).")
    @GetMapping("/{customerId}/invoices")
    public ApiResponse<PageResponse<CustomerInvoice>> getInvoices(@PathVariable Long customerId,
                                                                  @RequestParam(defaultValue = "0") int page,
                                                                  @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(customerService.invoices(securityUtils.getCurrentUser(), customerId, page, size));
    }

    @Operation(summary = "Thêm khách tại quầy",
            description = "Không tạo tài khoản. Mã CUS + 6 số tự sinh; SĐT, email không trùng.")
    @PostMapping
    public ApiResponse<CustomerSummary> createCustomer(@Valid @RequestBody CreateRequest request) {
        CustomerSummary customer = customerService.create(securityUtils.getCurrentUser(), request);
        return new ApiResponse<>(true, "Đã tạo khách hàng " + customer.customerCode(), customer);
    }

    @Operation(summary = "Sửa khách hàng",
            description = "Admin: họ tên, SĐT, email, giới tính, ngày sinh. Nhân viên: chỉ họ tên + SĐT. Email của khách có tài khoản là email đăng nhập, không sửa được (400). Điểm không sửa tay.")
    @PutMapping("/{customerId}")
    public ApiResponse<CustomerSummary> updateCustomer(@PathVariable Long customerId, @Valid @RequestBody UpdateRequest request) {
        return new ApiResponse<>(true, "Đã cập nhật khách hàng",
                customerService.update(securityUtils.getCurrentUser(), customerId, request));
    }
}
