package com.lovetee.myaccount.service;

import com.lovetee.checkout.dto.MyOrderDtos.MyOrdersView;
import com.lovetee.checkout.service.MyOrderService;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.util.Masking;
import com.lovetee.couple.dto.response.CoupleSummaryResponse;
import com.lovetee.couple.dto.response.MyCoupleResponse;
import com.lovetee.couple.service.CoupleSummaryService;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerAddressRepository;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.myaccount.dto.OverviewDtos.*;
import com.lovetee.notification.repository.NotificationRepository;
import com.lovetee.voucher.dto.response.MyVoucherResponse;
import com.lovetee.voucher.service.VoucherService;
import com.lovetee.wallet.dto.WalletDtos.WalletOverview;
import com.lovetee.wallet.service.WalletQueryService;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

/**
 * "Tổng quan" of "Tài khoản của tôi": profile card, wallet, orders per tab and the latest ones, couple, vouchers,
 * unread notifications, open custom requests and a few suggestions tied to LoveTee features. Reuses the services of
 * each section (nothing is computed twice).
 */
@Service
@RequiredArgsConstructor
@Transactional
public class MyOverviewService {

    private static final int RECENT_ORDERS = 3;
    private static final int EXPIRING_DAYS = 7;
    private static final int MAX_SUGGESTIONS = 3;

    private final CustomerProfileRepository customerProfileRepository;
    private final CustomerAddressRepository addressRepository;
    private final MyOrderService myOrderService;
    private final WalletQueryService walletQueryService;
    private final CoupleSummaryService coupleSummaryService;
    private final VoucherService voucherService;
    private final NotificationRepository notificationRepository;
    private final NamedParameterJdbcTemplate jdbc;
    private final Clock clock;

    public OverviewView overview(Long customerId) {
        CustomerProfile me = customerProfileRepository.findById(customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy hồ sơ khách hàng"));
        ProfilePart profile = new ProfilePart(me.getFullName(), me.getAvatarUrl(), me.getLoveId(), Masking.email(me.getEmail()),
                me.getCreatedAt());

        WalletOverview wallet = walletQueryService.overview(customerId);
        WalletPart walletPart = new WalletPart(wallet.balance(), wallet.pendingTopupCount(), wallet.pendingWithdrawalCount());

        MyOrdersView orders = myOrderService.search(customerId, "all", null, 0, RECENT_ORDERS);
        OrdersPart ordersPart = new OrdersPart(orders.counts(), orders.page().getItems());

        CoupleSummaryResponse summary = coupleSummaryService.summary(customerId.intValue());
        CouplePart couple = couplePart(summary, customerId);

        LocalDateTime soon = LocalDateTime.now(clock).plusDays(EXPIRING_DAYS);
        List<MyVoucherResponse> vouchers = voucherService.getMyVouchers(customerId.intValue(), "available");
        VoucherPart voucherPart = new VoucherPart(vouchers.size(),
                vouchers.stream().filter(v -> v.expiresAt() != null && v.expiresAt().isBefore(soon)).count());

        long unread = me.getAccountId() == null ? 0 : notificationRepository.countByAccountIdAndIsReadFalse(me.getAccountId());
        Long open = jdbc.queryForObject("""
                SELECT COUNT(*) FROM custom_requests
                WHERE customer_id = :customerId AND status IN ('submitted', 'reviewing', 'revision_required', 'approved', 'printing')
                """, new MapSqlParameterSource("customerId", customerId), Long.class);

        return new OverviewView(profile, walletPart, ordersPart, couple, voucherPart, unread, open == null ? 0 : open,
                suggestions(me, customerId, couple, walletPart, orders.counts().all()));
    }

    private static CouplePart couplePart(CoupleSummaryResponse summary, Long customerId) {
        MyCoupleResponse couple = summary.couple();
        if (couple == null) {
            return new CouplePart(summary.state(), null, null, null, null, null, summary.invitations().size());
        }
        String partner = null;
        if (CoupleSummaryResponse.ACTIVE.equals(summary.state())) {
            boolean iAmOwner = couple.owner() != null && Objects.equals(couple.owner().customerId(), customerId.intValue());
            partner = iAmOwner ? (couple.partner() == null ? null : couple.partner().fullName())
                    : (couple.owner() == null ? null : couple.owner().fullName());
        } else if (couple.invitation() != null) {
            partner = couple.invitation().invitedName();
        }
        return new CouplePart(summary.state(), couple.coupleName(), couple.loveDays(), partner,
                couple.nextMilestone() == null ? null : couple.nextMilestone().milestoneName(),
                couple.nextMilestone() == null ? null : couple.nextMilestone().daysLeft(), summary.invitations().size());
    }

    /** Empty fields shown as an invitation to use a LoveTee feature, most useful first. */
    private List<Suggestion> suggestions(CustomerProfile me, Long customerId, CouplePart couple, WalletPart wallet, long orders) {
        List<Suggestion> list = new ArrayList<>();
        if (CoupleSummaryResponse.RECEIVED.equals(couple.state())) {
            list.add(new Suggestion("couple-received", "Bạn có lời mời ghép đôi",
                    "Chấp nhận để cùng đếm ngày yêu và nhận quà ở các cột mốc Love Day.", "/me/couple"));
        } else if (CoupleSummaryResponse.SINGLE.equals(couple.state())) {
            list.add(new Suggestion("couple", "Ghép đôi bằng ID LoveTee",
                    "Gửi ID " + me.getLoveId() + " cho người ấy hoặc nhập ID của họ để mở Love Day, voucher cặp đôi và quà cột mốc.",
                    "/me/couple"));
        }
        if (addressRepository.countByCustomerIdAndIsActiveTrue(customerId) == 0) {
            list.add(new Suggestion("address", "Thêm địa chỉ giao hàng",
                    "Lưu sẵn địa chỉ để đặt áo đôi chỉ trong vài chạm.", "/me/addresses"));
        }
        if (me.getDob() == null) {
            list.add(new Suggestion("dob", "Thêm ngày sinh",
                    "Điền ngày sinh để hồ sơ của bạn đầy đủ hơn.", "/me/profile"));
        }
        if (wallet.balance().compareTo(BigDecimal.ZERO) == 0 && orders > 0) {
            list.add(new Suggestion("wallet", "Nạp Ví LoveTee",
                    "Thanh toán đơn sau trong một chạm, đơn huỷ được hoàn về ví ngay.", "/me/wallet/topup"));
        }
        if (me.getAvatarUrl() == null) {
            list.add(new Suggestion("avatar", "Thêm ảnh đại diện",
                    "Ảnh giúp người ấy nhận ra bạn khi tra cứu ID LoveTee.", "/me/profile"));
        }
        return list.stream().limit(MAX_SUGGESTIONS).toList();
    }
}
