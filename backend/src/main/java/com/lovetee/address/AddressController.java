package com.lovetee.address;

import com.lovetee.common.apidoc.ApiDocGroups;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.ApiResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.concurrent.TimeUnit;

/** Public lists of provinces and wards (two levels, since 01/07/2025) for address forms; cached by browsers for a day. */
@Tag(name = ApiDocGroups.CATALOG)
@RestController
@RequestMapping("/api/v1/address")
public class AddressController {

    private static final CacheControl ONE_DAY = CacheControl.maxAge(1, TimeUnit.DAYS).cachePublic();

    private final AddressCatalog catalog;

    public AddressController(AddressCatalog catalog) {
        this.catalog = catalog;
    }

    public record ProvinceView(String code, String name, String fullName, String type, int wardCount) {
    }

    public record WardView(String code, String name, String fullName, String type) {
    }

    @Operation(summary = "Danh sách tỉnh / thành phố",
            description = "34 tỉnh / thành phố từ 01/07/2025 (mã theo danh mục của Cục Thống kê). Công khai, trình duyệt lưu 1 ngày.")
    @GetMapping("/provinces")
    public ResponseEntity<ApiResponse<List<ProvinceView>>> provinces() {
        List<ProvinceView> provinces = catalog.provinces().stream()
                .map(p -> new ProvinceView(p.code(), p.name(), p.fullName(), p.type(), p.wards().size()))
                .toList();
        return ResponseEntity.ok().cacheControl(ONE_DAY).body(ApiResponse.success(provinces));
    }

    @Operation(summary = "Phường / xã của một tỉnh",
            description = "Phường, xã, đặc khu của tỉnh / thành phố (mã 2 chữ số). Mã không tồn tại → 404.")
    @GetMapping("/provinces/{provinceCode}/wards")
    public ResponseEntity<ApiResponse<List<WardView>>> wards(@PathVariable String provinceCode) {
        AddressCatalog.Province province = catalog.province(provinceCode)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tỉnh / thành phố mã " + provinceCode));
        List<WardView> wards = province.wards().stream()
                .map(w -> new WardView(w.code(), w.name(), w.fullName(), w.type()))
                .toList();
        return ResponseEntity.ok().cacheControl(ONE_DAY).body(ApiResponse.success(wards));
    }
}
