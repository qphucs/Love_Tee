package com.lovetee.myaccount.dto;

import com.lovetee.checkout.dto.MyOrderDtos.OrderCard;
import com.lovetee.checkout.dto.MyOrderDtos.TabCounts;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/** GET /me/overview: the "Tổng quan" page of "Tài khoản của tôi" in one call. */
public final class OverviewDtos {

    private OverviewDtos() {
    }

    public record ProfilePart(String fullName, String avatarUrl, String loveId, String emailMasked, LocalDateTime memberSince) {
    }

    public record WalletPart(BigDecimal balance, long pendingTopups, long pendingWithdrawals) {
    }

    public record OrdersPart(TabCounts counts, List<OrderCard> recent) {
    }

    /** state as in GET /me/couple/summary; partnerName = the other member; nextMilestone* only when active. */
    public record CouplePart(String state, String coupleName, Long loveDays, String partnerName, String nextMilestoneName,
                             Long nextMilestoneDaysLeft, int invitationsWaiting) {
    }

    public record VoucherPart(long available, long expiringSoon) {
    }

    /** A thing worth doing next, tied to a LoveTee feature (to = page of the shop). */
    public record Suggestion(String key, String title, String description, String to) {
    }

    public record OverviewView(ProfilePart profile, WalletPart wallet, OrdersPart orders, CouplePart couple,
                               VoucherPart vouchers, long unreadNotifications, long openCustomInquiries,
                               List<Suggestion> suggestions) {
    }
}
