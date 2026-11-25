package com.lovetee.checkout.dto;

import lombok.*;

import java.math.BigDecimal;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CheckoutPreviewResponse {
    private BigDecimal subtotalAmount;
    private BigDecimal customizationFee;
    private BigDecimal discountAmount;
    private BigDecimal shippingFee;
    /** How the fee was computed: zone ("Nội tỉnh", "Liên miền"...), weight of the lines, free from 499.000 ₫. */
    private String shippingZone;
    private Integer shippingWeightGrams;
    /** Driving distance from the shop measured by the map service; null when it could not answer (zone estimate). */
    private Integer shippingDistanceMeters;
    /** Driving time of that route (seconds); null with the zone estimate. */
    private Integer shippingDurationSeconds;
    /** goong | osrm | estimate: which service measured the distance (estimate = province zone). */
    private String shippingSource;
    private Boolean freeShipping;
    private BigDecimal grandTotal;
    private List<AppliedVoucherResponse> appliedVouchers;
    /** Codes typed for the order that cannot be used, with the reason. */
    private List<RejectedVoucherResponse> rejectedVouchers;
    private ReceiverInfoResponse receiver;
}
