package com.lovetee.inventory.entity;

import java.util.Arrays;
import java.util.Optional;

/** stock_movements.type (CK_stock_movements_type). The only reasons a stock quantity may change. */
public enum StockMovementType {
    IMPORT("import", "Nhập hàng"),
    ADJUST("adjust", "Điều chỉnh kiểm kê"),
    DISPOSE("dispose", "Xuất huỷ"),
    EXPORT("export", "Xuất hàng"),
    DISCONTINUE("discontinue", "Ngừng kinh doanh"),
    POS_SALE("pos_sale", "Bán tại quầy"),
    ONLINE_SALE("online_sale", "Xuất đơn online"),
    CANCEL_RESTORE("cancel_restore", "Hoàn hàng (hủy / hoàn tiền)"),
    POS_RETURN("pos_return", "Khách trả hàng tại quầy");

    private final String code;
    private final String label;

    StockMovementType(String code, String label) {
        this.code = code;
        this.label = label;
    }

    public String getCode() {
        return code;
    }

    public String getLabel() {
        return label;
    }

    public static Optional<StockMovementType> fromCode(String code) {
        return Arrays.stream(values()).filter(type -> type.code.equals(code)).findFirst();
    }

    /** A sale that took the stock of an invoice (reversed when the invoice is cancelled). */
    public boolean isSale() {
        return this == POS_SALE || this == ONLINE_SALE;
    }
}
