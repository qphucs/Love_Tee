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

/**
 * Staff management (admin only). No DELETE: a staff member is set to "nghỉ việc" (status false, account locked).
 * Paging: page (zero-based), size, sort = staffCode | fullName | createdAt with ,asc / ,desc.
 */
@RestController
@RequestMapping("/api/v1/admin/staff")
@RequiredArgsConstructor
public class StaffController {

    private final StaffService staffService;

    @GetMapping("/statistics")
    public ApiResponse<StaffStatisticsResponse> getStatistics() {
        return ApiResponse.success(staffService.getStatistics());
    }

    @GetMapping("/positions")
    public ApiResponse<List<String>> getPositions() {
        return ApiResponse.success(staffService.getDistinctPositions());
    }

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
    @GetMapping("/{id}")
    public ApiResponse<StaffDetail> getStaffById(@PathVariable("id") Integer id) {
        return ApiResponse.success(staffService.getStaffDetail(id));
    }

    @GetMapping("/{id}/shifts")
    public ApiResponse<PageResponse<ShiftRow>> getShifts(@PathVariable("id") Integer id,
                                                         @RequestParam(defaultValue = "0") int page,
                                                         @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(staffService.getShifts(id, page, size));
    }

    @PostMapping("/{id}/reset-password")
    public ApiResponse<StaffResponse> resetPassword(@PathVariable("id") Integer id, @Valid @RequestBody ResetPasswordRequest request) {
        return new ApiResponse<>(true, "Đã đặt lại mật khẩu", staffService.resetPassword(id, request));
    }

    @PostMapping
    public ApiResponse<StaffResponse> createStaff(@Valid @RequestBody CreateStaffRequest request) {
        StaffResponse staff = staffService.createStaff(request);
        return new ApiResponse<>(true, "Đã thêm nhân viên " + staff.getStaffCode(), staff);
    }

    @PutMapping("/{id}")
    public ApiResponse<StaffResponse> updateStaff(
            @PathVariable("id") Integer id,
            @Valid @RequestBody UpdateStaffRequest request
    ) {
        return ApiResponse.success(staffService.updateStaff(id, request));
    }

    @PatchMapping("/{id}/status")
    public ApiResponse<StaffResponse> updateStaffStatus(
            @PathVariable("id") Integer id,
            @RequestBody UpdateStaffStatusRequest request
    ) {
        return ApiResponse.success(staffService.updateStaffStatus(id, request.getIsActive()));
    }

    @PutMapping("/{id}/status")
    public ApiResponse<StaffResponse> updateStaffStatusPut(
            @PathVariable("id") Integer id,
            @RequestBody UpdateStaffStatusRequest request
    ) {
        return ApiResponse.success(staffService.updateStaffStatus(id, request.getIsActive()));
    }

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

    @GetMapping("/import-template")
    public ResponseEntity<byte[]> importTemplate() throws IOException {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"mau-nhap-nhan-vien.xlsx\"")
                .contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                .body(staffService.importTemplate());
    }

    @PostMapping(value = "/import", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<ExcelImportResult> importStaff(@RequestParam("file") MultipartFile file) throws IOException {
        return ApiResponse.success(staffService.importFromExcel(file));
    }
}
