package com.lovetee.voucher.dto.request;

import jakarta.validation.constraints.*;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/** Body of POST /admin/vouchers and PUT /admin/vouchers/{id}. Cross-field rules are checked by AdminVoucherService. */
@Data
public class VoucherUpsertRequest {

    /** Create only: empty = generated (VC000001). Never changed after the creation. */
    @Size(max = 30, message = "Mã voucher tối đa 30 ký tự")
    private String code;

    @NotBlank(message = "Vui lòng nhập tên voucher")
    @Size(max = 200, message = "Tên voucher tối đa 200 ký tự")
    private String title;

    @NotBlank(message = "Vui lòng chọn loại giảm giá")
    private String discountType;

    /** percent: 1-100; fixed: amount in dong. Not used (stored as 0) for free shipping and gift vouchers. */
    @DecimalMin(value = "0", message = "Giá trị giảm không được âm")
    @Digits(integer = 13, fraction = 0, message = "Giá trị giảm phải là số nguyên")
    private BigDecimal discountValue;

    @DecimalMin(value = "0", message = "Giá trị đơn tối thiểu không được âm")
    @Digits(integer = 13, fraction = 0, message = "Giá trị đơn tối thiểu phải là số nguyên (đồng)")
    private BigDecimal minInvoiceValue;

    @DecimalMin(value = "1", message = "Mức giảm tối đa phải lớn hơn 0")
    @Digits(integer = 13, fraction = 0, message = "Mức giảm tối đa phải là số nguyên (đồng)")
    private BigDecimal maxDiscountAmount;

    @Min(value = 0, message = "Giới hạn lượt dùng không được âm (0 = không giới hạn)")
    private Integer usageLimit;

    private Boolean isCoupleOnly;

    private Boolean isPublic;

    @NotNull(message = "Vui lòng chọn ngày bắt đầu")
    private LocalDateTime startDate;

    @NotNull(message = "Vui lòng chọn ngày kết thúc")
    private LocalDateTime endDate;

    private Boolean isActive;

    /** all | online | pos (null = all). Free-shipping vouchers are always online. */
    private String channel;

    /** Only for a customer without any order yet. */
    private Boolean firstOrderOnly;

    /** Gift vouchers: a variant of a gift item ("Quà tặng") and how many come with an order (1-5, null = 1). */
    private Integer giftVariantId;

    @Min(value = 1, message = "Số lượng quà từ 1 đến 5")
    @Max(value = 5, message = "Số lượng quà từ 1 đến 5")
    private Integer giftQuantity;
}
