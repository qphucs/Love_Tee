package com.lovetee.store.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.time.LocalDateTime;

/** Stores and warehouses (admin "Cửa hàng & kho"). */
public final class StoreDtos {

    private StoreDtos() {
    }

    /** activeStaff: staff profiles working there; openShifts: POS shifts not closed; units: total stock. */
    public record StoreResponse(Integer storeId, String storeCode, String storeName, String phone, String address,
                                Boolean isWarehouse, Boolean isActive, long activeStaff, long openShifts, long skuInStock,
                                long units, LocalDateTime createdAt, LocalDateTime updatedAt) {
    }

    /** Body of POST and PUT /admin/stores. The code is generated (CH + number) and cannot be sent. */
    @Data
    public static class StoreRequest {
        @NotBlank(message = "Vui lòng nhập tên cửa hàng/kho")
        @Size(max = 100, message = "Tên tối đa 100 ký tự")
        private String storeName;

        @Pattern(regexp = "^$|^0[0-9]{9,10}$", message = "Số điện thoại gồm 10–11 chữ số và bắt đầu bằng 0")
        private String phone;

        @NotBlank(message = "Vui lòng nhập địa chỉ")
        @Size(max = 500, message = "Địa chỉ tối đa 500 ký tự")
        private String address;

        /** true = the warehouse of the online shop (only one active warehouse). */
        private Boolean isWarehouse;
    }
}
