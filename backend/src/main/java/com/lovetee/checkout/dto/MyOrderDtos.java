package com.lovetee.checkout.dto;

import com.lovetee.common.response.PageResponse;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/** "Đơn mua" of the signed-in customer: tabs with counts, order cards, reorder result. */
public final class MyOrderDtos {

    private MyOrderDtos() {
    }

    /** Orders per tab for the current keyword (cancelled = cancelled + refunded). */
    public record TabCounts(long all, long pending, long processing, long shipping, long completed, long cancelled) {
    }

    /** One line of an order card; imageUrl = thumbnail of the product (null for custom shirts and sets). */
    public record OrderLine(String productName, String option, int quantity, BigDecimal lineTotal, String imageUrl,
                            boolean custom) {
    }

    /** paymentMethod = method of the part not paid from the wallet ("wallet" when the wallet paid everything). */
    public record OrderCard(Long invoiceId, String invoiceCode, String invoiceChannel, String invoiceStatus,
                            String statusLabel, String paymentStatus, String paymentMethod, BigDecimal walletAmount,
                            BigDecimal grandTotal, int itemCount, List<OrderLine> lines, int moreLines,
                            LocalDateTime createdAt, boolean canCancel, boolean canReorder) {
    }

    public record MyOrdersView(String tab, String keyword, TabCounts counts, PageResponse<OrderCard> page) {
    }

    public record SkippedLine(String productName, String reason) {
    }

    /** "Mua lại": lines put back into the cart and lines that could not be (with the reason). */
    public record ReorderResult(int addedLines, int addedQuantity, List<SkippedLine> skipped) {
    }
}
