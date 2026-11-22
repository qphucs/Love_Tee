package com.lovetee.v2.store;

import com.lovetee.common.exception.ForbiddenException;
import com.lovetee.common.response.ApiVersion;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.customer.dto.CustomerDtos.*;
import com.lovetee.customer.service.CustomerManagementService;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.security.Roles;
import com.lovetee.v2.common.V2Page;
import com.lovetee.v2.common.V2Paging;
import com.lovetee.v2.common.V2Params;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.time.LocalDate;
import java.util.List;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import io.swagger.v3.oas.annotations.responses.ApiResponse;

/**
 * API v2, customers for the staff and the admin. Staff change name and phone only; the admin edits email, gender, birthday and locks / unlocks. No DELETE (soft delete: status).
 */
@Tag(name = ApiDocGroups.CUSTOMER, description = ApiDocGroups.CUSTOMER_DESC)
@RestController
@RequestMapping(ApiVersion.V2 + "/staff/customers")
@RequiredArgsConstructor
public class StoreCustomerV2Controller {

    private final CustomerManagementService customerService;
    private final SecurityUtils securityUtils;

    /** Body of PATCH: { "status": "blocked" } or { "status": "active" }. */
    public record CustomerPatch(
            @NotBlank(message = "Vui lòng chọn trạng thái")
            @Pattern(regexp = "^(active|blocked)$", message = "Trạng thái chỉ là active hoặc blocked") String status) {
    }

    /**
     * keyword: code, name, phone or email; status: active | blocked; type: online | counter;
     * sort: code | name | createdAt | orders | spent | points with ,asc / ,desc.
     */
    @Operation(summary = "Danh sách khách hàng",
            description = "status: active | blocked; type: online | counter; couple: in_love | single; sort: code | name | createdAt | orders | spent | points | loveDays. v1: GET /admin|staff/customers")
    @GetMapping
    public V2Page<CustomerSummary> list(@RequestParam(required = false) String keyword,
                                        @RequestParam(required = false) String status,
                                        @RequestParam(required = false) String type,
                                        @RequestParam(required = false) String couple,
                                        @RequestParam(required = false) String sort,
                                        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
                                        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
                                        @RequestParam(defaultValue = "0") int page,
                                        @RequestParam(defaultValue = "10") int size) {
        V2Paging paging = V2Paging.of(page, size);
        return V2Page.of(customerService.search(securityUtils.getCurrentUser(), keyword,
                V2Params.oneOf("status", status, List.of("active", "blocked")),
                V2Params.oneOf("type", type, List.of("online", "counter")),
                V2Params.oneOf("couple", couple, List.of("in_love", "single")),
                V2Params.sort(sort, List.of("code", "name", "createdAt", "orders", "spent", "points", "loveDays")),
                fromDate, toDate, paging.page(), paging.size()));
    }

    /** Information, addresses, usable vouchers and the couple. */
    @Operation(summary = "Chi tiết khách hàng",
            description = "v1: GET /admin|staff/customers/{id}")
    @GetMapping("/{customerId}")
    public CustomerDetail get(@PathVariable Long customerId) {
        return customerService.detail(securityUtils.getCurrentUser(), customerId);
    }

    /** Invoices of the customer (online and counter), newest first. */
    @Operation(summary = "Hoá đơn của khách",
            description = "Phân trang. v1: GET …/customers/{id}/invoices")
    @GetMapping("/{customerId}/invoices")
    public V2Page<CustomerInvoice> invoices(@PathVariable Long customerId,
                                            @RequestParam(defaultValue = "0") int page,
                                            @RequestParam(defaultValue = "10") int size) {
        V2Paging paging = V2Paging.of(page, size);
        return V2Page.of(customerService.invoices(securityUtils.getCurrentUser(), customerId, paging.page(), paging.size()));
    }

    /** Counter customer without an account: 201, code CUS + 6 digits. */
    @Operation(summary = "Thêm khách tại quầy",
            description = "201 + Location; mã CUS tự sinh. v1: POST /admin|staff/customers",
            responses = {@ApiResponse(responseCode = "201", description = "Đã tạo (header Location trỏ tới tài nguyên mới)")})
    @PostMapping
    public ResponseEntity<CustomerSummary> create(@Valid @RequestBody CreateRequest request) {
        CustomerSummary customer = customerService.create(securityUtils.getCurrentUser(), request);
        return ResponseEntity.created(URI.create(ApiVersion.V2 + "/staff/customers/" + customer.customerId())).body(customer);
    }

    /** Admin: name, phone, email, gender, birthday; staff: name and phone. The sign-in email of an account stays (400). */
    @Operation(summary = "Sửa khách hàng",
            description = "Nhân viên chỉ đổi tên + SĐT. v1: PUT /admin|staff/customers/{id}")
    @PutMapping("/{customerId}")
    public CustomerSummary update(@PathVariable Long customerId, @Valid @RequestBody UpdateRequest request) {
        return customerService.update(securityUtils.getCurrentUser(), customerId, request);
    }

    /** Lock / unlock (admin only): a blocked customer cannot sign in. */
    @Operation(summary = "Khoá / mở khoá khách hàng",
            description = "PATCH { status: blocked | active }, chỉ admin (nhân viên → 403). v1: PUT /admin/customers/{id}/status")
    @PatchMapping("/{customerId}")
    public CustomerSummary changeStatus(@PathVariable Long customerId, @Valid @RequestBody CustomerPatch patch) {
        AuthenticatedUser user = securityUtils.getCurrentUser();
        if (!Roles.isAdmin(user.role())) {
            throw new ForbiddenException("Chỉ quản trị viên được khoá / mở khoá khách hàng");
        }
        return customerService.setStatus(customerId, patch.status());
    }
}
