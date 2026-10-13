package com.lovetee.staff;

import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.response.PageResponse;
import com.lovetee.staff.dto.StaffDtos.ResetPasswordRequest;
import com.lovetee.staff.dto.StaffDtos.ShiftRow;
import com.lovetee.staff.dto.StaffDtos.StaffDetail;
import com.lovetee.staff.dto.*;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import com.lovetee.common.apidoc.ApiFlag;

/**
 * Staff management (admin only). No DELETE: a staff member is set to "nghỉ việc" (status false, account locked).
 * Paging: page (zero-based), size, sort = staffCode | fullName | createdAt with ,asc / ,desc.
 */
@Tag(name = ApiDocGroups.ADMIN_STAFF, description = ApiDocGroups.ADMIN_STAFF_DESC)
@RestController
@RequestMapping("/api/v1/admin/staff")
@RequiredArgsConstructor
public class StaffController {

    private final StaffService staffService;

    @Operation(summary = "Số liệu nhân viên",
            description = "Tổng, đang làm, đã nghỉ, mới trong tháng.")
    @GetMapping("/statistics")
    public ApiResponse<StaffStatisticsResponse> getStatistics() {
        return ApiResponse.success(staffService.getStatistics());
    }

    @Operation(summary = "Danh sách chức vụ đang dùng")
    @GetMapping("/positions")
    public ApiResponse<List<String>> getPositions() {
        return ApiResponse.success(staffService.getDistinctPositions());
    }

    @Operation(summary = "Danh sách nhân viên",
            description = "status: true | false; lọc chức vụ, cửa hàng; sort: staffCode | fullName | createdAt.")
    @GetMapping
    public ApiResponse<PageResponse<StaffResponse>> getStaff(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) Boolean status,
            @RequestParam(required = false) String position,
            @RequestParam(required = false) Integer storeId,
            @PageableDefault(size = 10, sort = "staffId", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        return ApiResponse.success(staffService.getStaffPage(keyword, status, position, storeId, pageable));
    }

    /** Information, store, POS sales and the open shift. */
    @Operation(summary = "Chi tiết nhân viên",
            description = "Thông tin, cửa hàng, doanh số tại quầy (tổng + tháng này) và ca đang mở.")
    @GetMapping("/{id}")
    public ApiResponse<StaffDetail> getStaffById(@PathVariable("id") Integer id) {
        return ApiResponse.success(staffService.getStaffDetail(id));
    }

    @Operation(summary = "Ca làm của nhân viên",
            description = "Giờ mở / đóng, tiền mặt dự kiến / thực tế / chênh lệch, số hoá đơn, doanh thu. Phân trang.")
    @GetMapping("/{id}/shifts")
    public ApiResponse<PageResponse<ShiftRow>> getShifts(@PathVariable("id") Integer id,
                                                         @RequestParam(defaultValue = "0") int page,
                                                         @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(staffService.getShifts(id, page, size));
    }

    @Operation(summary = "Đặt lại mật khẩu nhân viên",
            description = "Nhập mật khẩu mới 2 lần.")
    @PostMapping("/{id}/reset-password")
    public ApiResponse<StaffResponse> resetPassword(@PathVariable("id") Integer id, @Valid @RequestBody ResetPasswordRequest request) {
        return new ApiResponse<>(true, "Đã đặt lại mật khẩu", staffService.resetPassword(id, request));
    }

    @Operation(summary = "Thêm nhân viên",
            description = "Tạo kèm tài khoản vai trò staff; mã NV tự sinh; cửa hàng bắt buộc và đang hoạt động.")
    @PostMapping
    public ApiResponse<StaffResponse> createStaff(@Valid @RequestBody CreateStaffRequest request) {
        StaffResponse staff = staffService.createStaff(request);
        return new ApiResponse<>(true, "Đã thêm nhân viên " + staff.getStaffCode(), staff);
    }

    @Operation(summary = "Sửa nhân viên",
            description = "Họ tên, SĐT, chức vụ, cửa hàng. Email đăng nhập không đổi được (400).")
    @PutMapping("/{id}")
    public ApiResponse<StaffResponse> updateStaff(
            @PathVariable("id") Integer id,
            @Valid @RequestBody UpdateStaffRequest request
    ) {
        return ApiResponse.success(staffService.updateStaff(id, request));
    }

    @Operation(summary = "Nghỉ việc / làm lại (PATCH)",
            description = "Giống bản PUT bên dưới, giữ cho tương thích.")
    @ApiFlag("legacy")
    @PatchMapping("/{id}/status")
    public ApiResponse<StaffResponse> updateStaffStatus(
            @PathVariable("id") Integer id,
            @RequestBody UpdateStaffStatusRequest request
    ) {
        return ApiResponse.success(staffService.updateStaffStatus(id, request.getIsActive()));
    }

    @Operation(summary = "Nghỉ việc / làm lại",
            description = "isActive = false khoá tài khoản (không đăng nhập, không mở ca). 409 khi đang có ca mở hoặc admin tự khoá chính mình; làm lại cần cửa hàng đang hoạt động.")
    @PutMapping("/{id}/status")
    public ApiResponse<StaffResponse> updateStaffStatusPut(
            @PathVariable("id") Integer id,
            @RequestBody UpdateStaffStatusRequest request
    ) {
        return ApiResponse.success(staffService.updateStaffStatus(id, request.getIsActive()));
    }

    @Operation(summary = "Xuất Excel danh sách nhân viên",
            description = "Trả file .xlsx theo bộ lọc hiện tại.")
    @GetMapping("/export")
    public ResponseEntity<byte[]> exportStaff(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) Boolean status,
            @RequestParam(required = false) String position,
            @RequestParam(required = false) Integer storeId
    ) throws IOException {
        byte[] excelBytes = staffService.exportToExcel(keyword, status, position, storeId);

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"danh-sach-nhan-vien.xlsx\"")
                .contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                .body(excelBytes);
    }

    @Operation(summary = "Tải file Excel mẫu",
            description = "File .xlsx có sẵn tiêu đề cột.")
    @GetMapping("/import-template")
    public ResponseEntity<byte[]> importTemplate() throws IOException {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"mau-nhap-nhan-vien.xlsx\"")
                .contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                .body(staffService.importTemplate());
    }

    @Operation(summary = "Nhập nhân viên từ Excel",
            description = "multipart: file .xlsx. Bỏ qua cột mã; cửa hàng phải đang hoạt động; trả số dòng thành công và lỗi từng dòng.")
    @PostMapping(value = "/import", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<ExcelImportResult> importStaff(@RequestParam("file") MultipartFile file) throws IOException {
        return ApiResponse.success(staffService.importFromExcel(file));
    }
}
