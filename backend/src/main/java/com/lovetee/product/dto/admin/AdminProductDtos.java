package com.lovetee.product.dto.admin;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/** Responses of the admin product screens that are not product views. */
public final class AdminProductDtos {

    private AdminProductDtos() {
    }

    /**
     * What a discontinuation ("Ngừng kinh doanh") of a product or a variant would do: skuWithStock SKUs holding
     * units units in total go to 0. Blocked while online orders not confirmed yet (pending) contain it.
     */
    public record DiscontinueCheck(String code, String name, int skuWithStock, int units, List<String> pendingInvoiceCodes,
                                   boolean blocked) {
    }

    /** Can this name be used? When not: the product that has it and the message to show. */
    public record NameCheck(boolean available, String productCode, String productName, String message) {
    }

    /** Result of a discontinuation or of a reactivation. */
    public record StatusChangeResult(String code, boolean active, int skuWrittenOff, int unitsWrittenOff,
                                     int variantsChanged) {
    }

    /** One sold line of the product ("lịch sử bán gần đây"); prices are the invoice snapshot. */
    public record ProductSaleRow(Long invoiceId, String invoiceCode, String channel, String invoiceStatus,
                                 String paymentStatus, String buyerName, String sku, String option,
                                 int quantity, BigDecimal unitPrice, BigDecimal lineTotal, LocalDateTime createdAt) {
    }
}
