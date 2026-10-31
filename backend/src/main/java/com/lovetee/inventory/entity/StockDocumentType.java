package com.lovetee.inventory.entity;

import java.util.Arrays;
import java.util.Optional;

/** stock_documents.document_type: the three stock documents, each with its code prefix (PN / PK / PH). */
public enum StockDocumentType {
    IMPORT("import", "Phiếu nhập hàng", StockMovementType.IMPORT),
    ADJUST("adjust", "Phiếu kiểm kê", StockMovementType.ADJUST),
    DISPOSE("dispose", "Phiếu xuất huỷ", StockMovementType.DISPOSE);

    private final String code;
    private final String label;
    private final StockMovementType movementType;

    StockDocumentType(String code, String label, StockMovementType movementType) {
        this.code = code;
        this.label = label;
        this.movementType = movementType;
    }

    public String getCode() {
        return code;
    }

    public String getLabel() {
        return label;
    }

    public StockMovementType getMovementType() {
        return movementType;
    }

    public static Optional<StockDocumentType> fromCode(String code) {
        return Arrays.stream(values()).filter(type -> type.code.equalsIgnoreCase(code == null ? "" : code.trim())).findFirst();
    }
}
