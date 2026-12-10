package com.lovetee.voucher.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "vouchers")
@Getter
@Setter
public class Voucher {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "voucher_id")
    private Integer voucherId;

    @Column(name = "code", nullable = false, unique = true)
    private String code;

    @Column(name = "title", nullable = false)
    private String title;

    @Column(name = "discount_type", nullable = false)
    private String discountType; // percent, fixed, gift, free_shipping

    @Column(name = "discount_value")
    private BigDecimal discountValue;

    @Column(name = "min_invoice_value")
    private BigDecimal minInvoiceValue;

    @Column(name = "max_discount_amount")
    private BigDecimal maxDiscountAmount;

    @Column(name = "usage_limit")
    private Integer usageLimit = 0;

    @Column(name = "used_count")
    private Integer usedCount = 0;

    @Column(name = "is_couple_only")
    private Boolean isCoupleOnly = false;

    @Column(name = "start_date")
    private LocalDateTime startDate;

    @Column(name = "end_date")
    private LocalDateTime endDate;

    @Column(name = "is_active")
    private Boolean isActive = true;

    /** 1 = public code any customer may type once; 0 = only usable when issued (milestone, shop). */
    @Column(name = "is_public", nullable = false)
    private Boolean isPublic = false;

    /** Where it can be used: all | online | pos (free shipping: online). See VoucherChannel. */
    @Column(name = "channel", nullable = false, length = 10)
    private String channel = VoucherChannel.ALL.getCode();

    /** 1 = only for a customer without any invoice (cancelled / refunded ones not counted). */
    @Column(name = "first_order_only", nullable = false)
    private Boolean firstOrderOnly = false;

    /** Gift vouchers: the gift item variant handed over with the order and how many (1-5). */
    @Column(name = "gift_variant_id")
    private Integer giftVariantId;

    @Column(name = "gift_quantity")
    private Integer giftQuantity;

    public VoucherChannel channelEnum() {
        return VoucherChannel.fromCode(channel);
    }

    public VoucherDiscountType discountTypeEnum() {
        return VoucherDiscountType.fromCode(discountType);
    }
}
