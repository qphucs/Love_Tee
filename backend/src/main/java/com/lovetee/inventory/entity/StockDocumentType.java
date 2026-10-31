package com.lovetee.inventory.entity;

import java.util.Arrays;
import java.util.Optional;

/**
 * stock_documents.document_type: the stock documents, each with its code prefix: receipt PN, issue PX (returned to the
 * supplier, internal use, gift...), stocktake PK, disposal PH (damaged goods).
 */
public enum StockDocumentType {
<<<<<<< HEAD
    IMPORT("import", "Phiếu nhập hàng", StockMovementType.IMPORT),
=======
    IMPORT("import", "Phiếu nhập kho", StockMovementType.IMPORT),
    EXPORT("export", "Phiếu xuất kho", StockMovementType.EXPORT),
>>>>>>> origin/feature/cart-checkout-invoice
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

    /** Pseudo type of the document list: every issue (export + dispose), "Xuất kho" tab. */
    public static final String OUT = "out";

    /** The document takes goods out of the stock (the lines are negative, never below the stock). */
    public boolean takesOut() {
        return this == EXPORT || this == DISPOSE;
    }

    public static Optional<StockDocumentType> fromCode(String code) {
        return Arrays.stream(values()).filter(type -> type.code.equalsIgnoreCase(code == null ? "" : code.trim())).findFirst();
    }
}
