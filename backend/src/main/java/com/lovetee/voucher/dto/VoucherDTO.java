package com.lovetee.voucher.dto;

import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDateTime;

public class VoucherDTO {

    @Data
    public static class VoucherCreateRequest {
        private String code;
        private String title;
        private String discountType;
        private BigDecimal discountValue;
        private BigDecimal minInvoiceValue;
        private BigDecimal maxDiscountAmount;
        private Integer usageLimit;
        private Boolean isCoupleOnly;
        private LocalDateTime startDate;
        private LocalDateTime endDate;
        private Boolean isActive;
    }

    @Data
    public static class VoucherUpdateRequest {
        private String code;
        private String title;
        private String discountType;
        private BigDecimal discountValue;
        private BigDecimal minInvoiceValue;
        private BigDecimal maxDiscountAmount;
        private Integer usageLimit;
        private Boolean isCoupleOnly;
        private LocalDateTime startDate;
        private LocalDateTime endDate;
        private Boolean isActive;
    }

    @Data
    public static class VoucherStatusRequest {
        private Boolean isActive;
    }

    @Data
    public static class VoucherResponse {
        private Integer voucherId;
        private String code;
        private String title;
        private String discountType;
        private BigDecimal discountValue;
        private BigDecimal minInvoiceValue;
        private BigDecimal maxDiscountAmount;
        private Integer usageLimit;
        private Integer usedCount;
        private Boolean isCoupleOnly;
        private LocalDateTime startDate;
        private LocalDateTime endDate;
        private Boolean isActive;
    }
    
    @Data
    public static class CustomerVoucherResponse {
        private Integer customerVoucherId;
        private Integer customerId;
        private Integer coupleId;
        private Integer voucherId;
        private String status;
        private LocalDateTime assignedAt;
        private LocalDateTime expiresAt;
        private LocalDateTime usedAt;
        private VoucherResponse voucher;
    }
    
    @Data
    public static class VoucherValidateRequest {
        private String code;
        private BigDecimal subtotalAmount;
        private BigDecimal shippingFee;
        private Integer coupleId;
    }
    
    @Data
    public static class VoucherValidateResponse {
        private Boolean valid;
        private Integer voucherId;
        private Integer customerVoucherId;
        private String code;
        private String discountType;
        private BigDecimal discountAmount;
        private String message;
    }
}
