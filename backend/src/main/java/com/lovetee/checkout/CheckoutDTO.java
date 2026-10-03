package com.lovetee.checkout;

import lombok.Data;
import java.math.BigDecimal;
import java.util.List;

public class CheckoutDTO {

    @Data
    public static class CheckoutPreviewRequest {
        private Integer addressId;
        private List<String> voucherCodes;
        private BigDecimal shippingFee;
    }

    @Data
    public static class CheckoutPreviewResponse {
        private BigDecimal subtotalAmount;
        private BigDecimal customizationFee;
        private BigDecimal discountAmount;
        private BigDecimal shippingFee;
        private BigDecimal grandTotal;
        private List<AppliedVoucher> appliedVouchers;
    }

    @Data
    public static class AppliedVoucher {
        private Integer voucherId;
        private Integer customerVoucherId;
        private String code;
        private BigDecimal discountAmount;
    }
    
    @Data
    public static class CreateInvoiceRequest {
        private Integer addressId;
        private List<String> voucherCodes;
        private BigDecimal shippingFee;
        private Integer coupleId;
        // Other fields like payment method, etc.
    }
}
