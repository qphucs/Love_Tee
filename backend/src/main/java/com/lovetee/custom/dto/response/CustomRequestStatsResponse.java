package com.lovetee.custom.dto.response;

import java.util.Map;

/**
 * GET /admin/custom-requests/stats.
 * byStatus: count per status code (every status present, 0 when none).
 * approvedAwaitingInvoice: approved without an invoice in effect. readyToPrint: approved with a confirmed invoice.
 */
public record CustomRequestStatsResponse(Map<String, Long> byStatus, long approvedAwaitingInvoice, long readyToPrint,
                                         long total) {
}
