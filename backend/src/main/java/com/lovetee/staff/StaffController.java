package com.lovetee.staff;

import com.lovetee.common.response.ApiResponse;
import com.lovetee.staff.dto.*;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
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
    public ApiResponse<Page<StaffResponse>> getStaff(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) Boolean status,
            @RequestParam(required = false) String position,
            @RequestParam(required = false) Integer storeId,
            @PageableDefault(size = 10, sort = "staffId", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        Page<StaffResponse> page = staffService.getStaffPage(keyword, status, position, storeId, pageable);
        return ApiResponse.success(page);
    }

    @GetMapping("/{id}")
    public ApiResponse<StaffResponse> getStaffById(@PathVariable("id") Integer id) {
        return ApiResponse.success(staffService.getStaffById(id));
    }

    @PostMapping
    public ApiResponse<StaffResponse> createStaff(@Valid @RequestBody CreateStaffRequest request) {
        return ApiResponse.success(staffService.createStaff(request));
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

    @PostMapping(value = "/import", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<ExcelImportResult> importStaff(@RequestParam("file") MultipartFile file) throws IOException {
        return ApiResponse.success(staffService.importFromExcel(file));
    }
}
