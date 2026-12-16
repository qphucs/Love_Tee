package com.lovetee.checkout.dto;

import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class InvoiceDetailResponse {
    private Long invoiceId;
    private String invoiceCode;
    private String invoiceChannel;
    private String invoiceStatus;
    private String paymentStatus;
    private String shippingStatus;
    /** Buyer snapshot (POS: the customer at the counter, "Khách lẻ" when none). */
    private String buyerName;
    private String buyerPhone;
    private String receiverName;
    private String receiverPhone;
    private String receiverFullAddress;
    private BigDecimal subtotalAmount;
    private BigDecimal customizationFee;
    private BigDecimal discountAmount;
    private BigDecimal shippingFee;
    /** Distance measured at order creation (metres); null when the map service fell back to the zone estimate. */
    private Integer shippingDistanceM;
    private Integer shippingDurationS;
    /** goong | osrm | estimate. */
    private String shippingSource;
    private BigDecimal grandTotal;
    private String paymentMethod;
    /** Part paid from Ví LoveTee (0 when none); paymentMethod is then the method of the rest, or "wallet". */
    private BigDecimal walletAmount;
    /** Online orders, from the shipping step. */
    private String carrierName;
    private String trackingCode;
    private String note;
    /** An online order waits for a bank transfer: the shop has not received it yet. */
    private boolean awaitingTransfer;
    /** Until when the goods are kept for that transfer (the order is cancelled after it); null = no limit. */
    private LocalDateTime paymentExpiresAt;
    /** Account, amount, transfer text and QR while the transfer is awaited; null otherwise. */
    private TransferInstruction transfer;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
    private List<InvoiceItemResponse> items;
    /** Status timeline (invoice_histories), oldest first. */
    private List<InvoiceHistoryResponse> histories;
    /** Money given back to the customer (refund slips): wallet, or bank transfer waiting / done. */
    private List<com.lovetee.checkout.dto.InvoiceRefundDtos.RefundView> refunds;
    /** Paid and not from the wallet (a confirmed transfer): what the customer chooses a destination for when cancelling. */
    private BigDecimal paidOutsideWallet;
}
