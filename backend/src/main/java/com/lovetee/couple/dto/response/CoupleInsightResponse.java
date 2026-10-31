package com.lovetee.couple.dto.response;

import com.lovetee.customer.dto.CustomerDtos.SizeCount;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/**
 * What the shop knows about a couple since they paired: what both bought (spentTogether = completed and paid
 * invoices of either member), their latest orders, the sizes each one buys, and the next moment to congratulate them
 * on (a Love Milestone or a whole year together). Null parts before pairing.
 */
public record CoupleInsightResponse(BigDecimal spentTogether, long ordersTogether, List<CoupleOrder> latestOrders,
                                    List<SizeCount> ownerSizes, List<SizeCount> partnerSizes,
                                    String nextMomentName, Integer nextMomentDays, Long daysToNextMoment) {

    /** An order of one of the members since they paired. */
    public record CoupleOrder(Long invoiceId, String invoiceCode, String buyerName, String channel, String status,
                              BigDecimal grandTotal, LocalDateTime createdAt) {
    }
}
