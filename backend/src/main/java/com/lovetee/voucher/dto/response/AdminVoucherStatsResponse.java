package com.lovetee.voucher.dto.response;

/**
 * GET /admin/vouchers/stats. running: active and inside the date range now; expiringSoon: active and ending within
 * 7 days; totalUsed: sum of used_count.
 */
public record AdminVoucherStatsResponse(long total, long running, long expiringSoon, long totalUsed) {
}
