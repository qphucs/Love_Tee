package com.lovetee.voucher.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.couple.entity.Couple;
import com.lovetee.couple.entity.CoupleStatus;
import com.lovetee.couple.entity.Milestone;
import com.lovetee.couple.repository.CoupleRepository;
import com.lovetee.couple.repository.MilestoneRepository;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.notification.entity.NotificationRefType;
import com.lovetee.notification.entity.NotificationType;
import com.lovetee.notification.repository.NotificationRepository;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.voucher.dto.request.VoucherValidateRequest;
import com.lovetee.voucher.dto.response.AvailableVoucherResponse;
import com.lovetee.voucher.dto.response.MyVoucherResponse;
import com.lovetee.voucher.dto.response.VoucherValidateResponse;
import com.lovetee.voucher.entity.CustomerVoucher;
import com.lovetee.voucher.entity.CustomerVoucherStatus;
import com.lovetee.voucher.entity.InvoiceVoucher;
import com.lovetee.voucher.entity.Voucher;
import com.lovetee.voucher.entity.VoucherDiscountType;
import com.lovetee.checkout.entity.InvoiceDetail;
import com.lovetee.checkout.repository.InvoiceRepository;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.product.repository.ProductVariantRepository;
import com.lovetee.voucher.dto.response.VoucherGiftResponse;
import com.lovetee.voucher.entity.VoucherChannel;
import com.lovetee.voucher.repository.CustomerVoucherRepository;
import com.lovetee.voucher.repository.InvoiceVoucherRepository;
import com.lovetee.voucher.repository.VoucherRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.function.Predicate;
import java.util.stream.Collectors;

/**
 * Customer side of vouchers: validation (rules in {@link VoucherEligibility}), the voucher wallet, consuming vouchers
 * when an invoice is created and giving them back when it is cancelled, issuing milestone vouchers and the daily
 * expiry job. The couple of the customer is always read here, never taken from the client.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class VoucherService {

    /** A milestone voucher is valid 30 days from claiming (never after the voucher's own end date). */
    public static final int MILESTONE_VOUCHER_VALID_DAYS = 30;
    /** Vouchers of the customer that expired within this many days are still listed (dimmed) in the picker. */
    static final int SHOW_EXPIRED_DAYS = 30;
    static final int REMIND_BEFORE_DAYS = 3;
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private final VoucherRepository voucherRepository;
    private final CustomerVoucherRepository customerVoucherRepository;
    private final InvoiceVoucherRepository invoiceVoucherRepository;
    private final CoupleRepository coupleRepository;
    private final MilestoneRepository milestoneRepository;
    private final CustomerProfileRepository customerProfileRepository;
    private final NotificationService notificationService;
    private final NotificationRepository notificationRepository;
    private final EntityManager entityManager;
    private final InvoiceRepository invoiceRepository;
    private final VoucherGifts voucherGifts;
    private final ProductVariantRepository variantRepository;
    private final Clock clock;

    /** Active couple of a customer as seen by the voucher rules. */
    private record CoupleContext(Integer coupleId, boolean hasPartner) {
        static final CoupleContext NONE = new CoupleContext(null, false);
    }

    // ------------------------------------------------------------------ validation

    @Transactional(readOnly = true)
    public VoucherValidateResponse validate(Integer customerId, VoucherValidateRequest request) {
        String code = normalize(request.getCode());
        Voucher voucher = voucherRepository.findByCode(code).orElse(null);
        VoucherEligibility.Result result = evaluate(voucher, customerId, coupleOf(customerId),
                request.getSubtotalAmount(), request.getShippingFee(), now(),
                orderContext(voucher, VoucherChannel.ONLINE, hasPriorOrder(customerId, null)));
        if (!result.valid()) {
            return new VoucherValidateResponse(false, result.message(), voucher == null ? null : voucher.getVoucherId(),
                    null, code, voucher == null ? null : voucher.getDiscountType(), null, BigDecimal.ZERO, code);
        }
        CustomerVoucher record = result.customerVoucher();
        return new VoucherValidateResponse(true, result.message(), voucher.getVoucherId(),
                record == null ? null : record.getCustomerVoucherId(), voucher.getCode(), voucher.getDiscountType(),
                describe(voucher), result.discountAmount(), VoucherDiscountCalculator.label(voucher));
    }

    /**
     * Checks the codes typed for an order of the channel (online | pos). At most one voucher of each group: one
     * discount (percent / fixed), one free-shipping and one gift voucher. strict (invoice creation): the first refused
     * code throws 400; otherwise refused codes are returned with reasons. A gift voucher carries its gift line.
     */
    @Transactional(readOnly = true)
    public VoucherApplication applyCodes(Integer customerId, List<String> codes, BigDecimal subtotal,
                                         BigDecimal shippingFee, boolean strict, VoucherChannel channel) {
        List<AppliedVoucher> applied = new ArrayList<>();
        List<RejectedVoucher> rejected = new ArrayList<>();
        if (codes == null || codes.isEmpty()) {
            return new VoucherApplication(applied, rejected);
        }
        CoupleContext couple = coupleOf(customerId);
        LocalDateTime now = now();
        Set<String> seen = new HashSet<>();
        Set<VoucherDiscountType.Group> usedGroups = new HashSet<>();
        boolean priorOrder = hasPriorOrder(customerId, null);
        for (String raw : codes) {
            String code = normalize(raw);
            if (code.isEmpty() || !seen.add(code)) {
                continue;
            }
            Voucher voucher = voucherRepository.findByCode(code).orElse(null);
            VoucherEligibility.Result result = evaluate(voucher, customerId, couple, subtotal, shippingFee, now,
                    orderContext(voucher, channel, priorOrder));
            if (!result.valid()) {
                rejected.add(new RejectedVoucher(code, result.message()));
                continue;
            }
            VoucherDiscountType.Group group = voucher.discountTypeEnum().group();
            if (!usedGroups.add(group)) {
                rejected.add(new RejectedVoucher(code, "Mỗi đơn chỉ dùng một voucher " + group.getLabel().toLowerCase(Locale.ROOT)));
                continue;
            }
            CustomerVoucher record = result.customerVoucher();
            boolean gift = voucher.discountTypeEnum() == VoucherDiscountType.GIFT;
            applied.add(new AppliedVoucher(voucher.getVoucherId(), record == null ? null : record.getCustomerVoucherId(),
                    voucher.getCode(), voucher.getDiscountType(), result.discountAmount(), VoucherDiscountCalculator.label(voucher),
                    gift ? voucher.getGiftVariantId() : null, gift ? giftQuantity(voucher) : null));
        }
        if (strict && !rejected.isEmpty()) {
            RejectedVoucher first = rejected.get(0);
            throw new BadRequestException("Voucher " + first.code() + " không dùng được: " + first.message());
        }
        return new VoucherApplication(applied, rejected);
    }

    // ------------------------------------------------------------------ invoice: consume / release

    /**
     * Marks the vouchers of a new invoice as used. Every voucher row is locked and every rule checked again so two
     * invoices cannot use the same voucher; an issued record becomes used, a public code gets a new "used" record
     * (the customer's single use). used_count + 1 and an invoice_vouchers row per voucher.
     */
    public void consume(Integer customerId, Integer invoiceId, BigDecimal subtotal, BigDecimal shippingFee,
                        List<AppliedVoucher> applied) {
        if (applied == null || applied.isEmpty()) {
            return;
        }
        LocalDateTime now = now();
        CoupleContext couple = coupleOf(customerId);
        // One order at a time per customer: a public code can then be used only once.
        customerProfileRepository.findForUpdate(customerId.longValue());

        List<AppliedVoucher> ordered = applied.stream().sorted(Comparator.comparing(AppliedVoucher::voucherId)).toList();
        for (AppliedVoucher item : ordered) {
            Voucher voucher = voucherRepository.findById(item.voucherId())
                    .orElseThrow(() -> new ConflictException("Voucher " + item.code() + " không còn tồn tại"));
            entityManager.refresh(voucher, LockModeType.PESSIMISTIC_WRITE);
            List<CustomerVoucher> owned = customerVoucherRepository.findOwnedOfVoucher(customerId, couple.coupleId(),
                    voucher.getVoucherId());
            owned.forEach(entityManager::refresh);

            // channel and gift stock were checked when the codes were applied (the gift line is in the invoice and
            // its stock is locked by the invoice creation); the first order is checked again, the new invoice excluded
            VoucherEligibility.Result result = VoucherEligibility.evaluate(new VoucherEligibility.Input(voucher, now,
                    subtotal, shippingFee, customerId, couple.coupleId(), couple.hasPartner(), owned,
                    new VoucherEligibility.Order(null, Boolean.TRUE.equals(voucher.getFirstOrderOnly())
                            && hasPriorOrder(customerId, invoiceId), null)));
            if (!result.valid()) {
                throw new ConflictException("Voucher " + voucher.getCode() + ": " + result.message());
            }
            if (result.discountAmount().compareTo(item.discountAmount()) != 0) {
                throw new ConflictException("Giá trị voucher " + voucher.getCode() + " vừa thay đổi, vui lòng đặt hàng lại");
            }

            CustomerVoucher record = result.customerVoucher();
            if (record != null) {
                entityManager.refresh(record, LockModeType.PESSIMISTIC_WRITE);
                if (!CustomerVoucherStatus.AVAILABLE.is(record.getStatus())) {
                    throw new ConflictException("Voucher " + voucher.getCode() + " vừa được sử dụng ở đơn khác");
                }
                record.setStatus(CustomerVoucherStatus.USED.getCode());
                record.setUsedAt(now);
            } else {
                record = new CustomerVoucher();
                record.setCustomerId(customerId);
                record.setVoucher(voucher);
                record.setStatus(CustomerVoucherStatus.USED.getCode());
                // assigned_at = used_at marks a record created when a public code was used
                record.setAssignedAt(now);
                record.setUsedAt(now);
                record = customerVoucherRepository.save(record);
            }
            voucher.setUsedCount((voucher.getUsedCount() == null ? 0 : voucher.getUsedCount()) + 1);

            InvoiceVoucher invoiceVoucher = new InvoiceVoucher();
            invoiceVoucher.setInvoiceId(invoiceId);
            invoiceVoucher.setVoucher(voucher);
            invoiceVoucher.setCustomerVoucher(record);
            invoiceVoucher.setDiscountAmount(item.discountAmount());
            invoiceVoucherRepository.save(invoiceVoucher);
        }
    }

    /**
     * An invoice was cancelled: used_count - 1 (never negative) for each of its vouchers; an issued voucher becomes
     * available again while it is still valid (expired otherwise); the record created for a public code is cancelled
     * so the customer may use the code again. invoice_vouchers rows are kept as history.
     */
    public void releaseVouchersOfInvoice(Integer invoiceId) {
        LocalDateTime now = now();
        for (InvoiceVoucher invoiceVoucher : invoiceVoucherRepository.findByInvoiceId(invoiceId)) {
            Voucher voucher = invoiceVoucher.getVoucher();
            entityManager.refresh(voucher, LockModeType.PESSIMISTIC_WRITE);
            voucher.setUsedCount(Math.max(0, (voucher.getUsedCount() == null ? 0 : voucher.getUsedCount()) - 1));

            CustomerVoucher record = invoiceVoucher.getCustomerVoucher();
            if (record == null) {
                continue;
            }
            entityManager.refresh(record, LockModeType.PESSIMISTIC_WRITE);
            if (!CustomerVoucherStatus.USED.is(record.getStatus())) {
                continue;
            }
            CustomerVoucherStatus released = releasedStatus(record, now);
            record.setStatus(released.getCode());
            if (released == CustomerVoucherStatus.AVAILABLE) {
                record.setUsedAt(null);
            }
        }
    }

    static CustomerVoucherStatus releasedStatus(CustomerVoucher record, LocalDateTime now) {
        if (record.isCreatedAtUse()) {
            return CustomerVoucherStatus.CANCELLED;
        }
        if (record.getExpiresAt() != null && !record.getExpiresAt().isAfter(now)) {
            return CustomerVoucherStatus.EXPIRED;
        }
        return CustomerVoucherStatus.AVAILABLE;
    }

    // ------------------------------------------------------------------ milestones

    /**
     * Voucher of a claimed milestone: customer_id = the member who claimed it, shared with the couple while it is
     * together, one use. expires_at = MIN(now + 30 days, the voucher's end date). 409 when the template voucher is
     * switched off or over.
     */
    public CustomerVoucher issueMilestoneVoucher(Integer customerId, Integer coupleId, Integer voucherId,
                                                 Integer milestoneId) {
        return issueCoupleVoucher(customerId, coupleId, voucherId, milestoneId, "Phần thưởng tạm ngưng, vui lòng liên hệ shop");
    }

    /**
     * Voucher given with a greeting of the shop ("Lịch kỷ niệm"): same rules as a milestone voucher (shared with the
     * couple, one use, 30 days at most), source "admin".
     */
    public CustomerVoucher issueGreetingVoucher(Integer customerId, Integer coupleId, Integer voucherId) {
        return issueCoupleVoucher(customerId, coupleId, voucherId, null, "Voucher này đã tắt hoặc hết hạn, hãy chọn voucher khác");
    }

    private CustomerVoucher issueCoupleVoucher(Integer customerId, Integer coupleId, Integer voucherId,
                                               Integer milestoneId, String unavailableMessage) {
        LocalDateTime now = now();
        Voucher voucher = voucherId == null ? null : voucherRepository.findById(voucherId).orElse(null);
        int limit = voucher == null || voucher.getUsageLimit() == null ? 0 : voucher.getUsageLimit();
        int used = voucher == null || voucher.getUsedCount() == null ? 0 : voucher.getUsedCount();
        if (voucher == null || !Boolean.TRUE.equals(voucher.getIsActive()) || !voucher.getEndDate().isAfter(now)
                || (voucher.getStartDate() != null && voucher.getStartDate().isAfter(now))
                || (limit > 0 && used >= limit)) {
            throw new ConflictException(unavailableMessage);
        }
        LocalDateTime expiresAt = now.plusDays(MILESTONE_VOUCHER_VALID_DAYS);
        if (voucher.getEndDate().isBefore(expiresAt)) {
            expiresAt = voucher.getEndDate();
        }
        CustomerVoucher record = new CustomerVoucher();
        record.setCustomerId(customerId);
        record.setCoupleId(coupleId);
        record.setVoucher(voucher);
        record.setMilestoneId(milestoneId);
        record.setStatus(CustomerVoucherStatus.AVAILABLE.getCode());
        record.setAssignedAt(now);
        record.setExpiresAt(expiresAt);
        return customerVoucherRepository.save(record);
    }

    // ------------------------------------------------------------------ customer wallet

    /** status: available | used | expired, empty = all. Own vouchers and those of the active couple. */
    @Transactional(readOnly = true)
    /** The wallet narrowed to one group (discount | shipping | gift); empty = all. */
    public List<MyVoucherResponse> getMyVouchers(Integer customerId, String status, String group) {
        List<MyVoucherResponse> all = getMyVouchers(customerId, status);
        if (group == null || group.isBlank()) {
            return all;
        }
        String wanted = group.trim().toLowerCase(Locale.ROOT);
        if (VoucherDiscountType.Group.fromCode(wanted).isEmpty()) {
            throw new BadRequestException("Nhóm voucher không hợp lệ: " + group);
        }
        return all.stream().filter(voucher -> wanted.equals(voucher.group())).toList();
    }

    public List<MyVoucherResponse> getMyVouchers(Integer customerId, String status) {
        String filter = status == null ? "" : status.trim().toLowerCase(Locale.ROOT);
        if (!filter.isEmpty() && !List.of("available", "used", "expired").contains(filter)) {
            throw new BadRequestException("Trạng thái voucher không hợp lệ: " + status);
        }
        LocalDateTime now = now();
        List<CustomerVoucher> records = customerVoucherRepository.findMine(customerId, coupleOf(customerId).coupleId());
        Map<Integer, String> milestoneNames = milestoneNames(records);

        Comparator<MyVoucherResponse> order = switch (filter) {
            case "available" -> Comparator.comparing(MyVoucherResponse::expiresAt, Comparator.nullsLast(Comparator.naturalOrder()));
            case "used" -> Comparator.comparing(MyVoucherResponse::usedAt, Comparator.nullsLast(Comparator.reverseOrder()));
            default -> Comparator.comparing(MyVoucherResponse::assignedAt, Comparator.nullsLast(Comparator.reverseOrder()));
        };
        return records.stream()
                .map(record -> toMyVoucher(record, effectiveStatus(record, now), milestoneNames, now))
                .filter(item -> filter.isEmpty() || filter.equals(item.status()))
                .sorted(order)
                .toList();
    }

    /**
     * Vouchers to pick for an order (GET /checkout/vouchers): the customer's own and couple vouchers and the public
     * codes not used yet, each with the discount it gives this order or the reason it cannot be used ("Đơn từ ...",
     * "Đơn đã được miễn phí vận chuyển", "Đã hết hạn" for own vouchers expired within 30 days). recommended marks the
     * biggest discount of each kind (one percent/fixed and one free-shipping voucher per order).
     */
    @Transactional(readOnly = true)
    public List<AvailableVoucherResponse> checkoutOptions(Integer customerId, BigDecimal subtotal, BigDecimal shippingFee,
                                                          VoucherChannel channel) {
        LocalDateTime now = now();
        boolean priorOrder = hasPriorOrder(customerId, null);
        CoupleContext couple = coupleOf(customerId);
        List<CustomerVoucher> mine = customerVoucherRepository.findMine(customerId, couple.coupleId());
        Map<Integer, String> milestoneNames = milestoneNames(mine);

        Map<Integer, List<CustomerVoucher>> ownedByVoucher = mine.stream()
                .collect(Collectors.groupingBy(cv -> cv.getVoucher().getVoucherId(), LinkedHashMap::new, Collectors.toList()));
        Map<Integer, Voucher> candidates = new LinkedHashMap<>();
        LocalDateTime expiredSince = now.minusDays(SHOW_EXPIRED_DAYS);
        mine.stream().filter(cv -> !CustomerVoucherStatus.USED.is(cv.getStatus()))
                .filter(cv -> CustomerVoucherStatus.AVAILABLE.is(cv.getStatus())
                        || (cv.getExpiresAt() != null && cv.getExpiresAt().isAfter(expiredSince)))
                .forEach(cv -> candidates.putIfAbsent(cv.getVoucher().getVoucherId(), cv.getVoucher()));
        Set<Integer> usedByMe = new HashSet<>(customerVoucherRepository.findUsedVoucherIds(customerId));
        voucherRepository.findRunningPublic(now).stream()
                .filter(voucher -> !usedByMe.contains(voucher.getVoucherId()))
                .forEach(voucher -> candidates.putIfAbsent(voucher.getVoucherId(), voucher));

        List<VoucherOption> options = new ArrayList<>();
        for (Voucher voucher : candidates.values()) {
            List<CustomerVoucher> owned = ownedByVoucher.getOrDefault(voucher.getVoucherId(), List.of());
            VoucherEligibility.Order order = orderContext(voucher, channel, priorOrder);
            VoucherEligibility.Result result = VoucherEligibility.evaluate(new VoucherEligibility.Input(voucher, now,
                    subtotal, shippingFee, customerId, couple.coupleId(), couple.hasPartner(), owned, order));
            boolean expiredOwn = result.reason().isExpired() && !owned.isEmpty();
            if (!result.valid() && !result.reason().isOrderCondition() && !expiredOwn) {
                continue;
            }
            CustomerVoucher record = result.customerVoucher() != null ? result.customerVoucher()
                    : owned.stream().filter(cv -> !CustomerVoucherStatus.USED.is(cv.getStatus()))
                    .max(Comparator.comparing(CustomerVoucher::getExpiresAt, Comparator.nullsFirst(Comparator.naturalOrder())))
                    .orElse(null);
            // below the minimum: what the voucher would give at the minimum, when nothing else stops it there
            BigDecimal reachMin = null;
            BigDecimal reachDiscount = null;
            if (result.reason() == VoucherEligibility.Reason.MIN_VALUE) {
                VoucherEligibility.Result atMin = VoucherEligibility.evaluate(new VoucherEligibility.Input(voucher, now,
                        voucher.getMinInvoiceValue(), shippingFee, customerId, couple.coupleId(), couple.hasPartner(), owned,
                        order));
                if (atMin.valid()) {
                    reachMin = voucher.getMinInvoiceValue();
                    reachDiscount = atMin.discountAmount();
                }
            }
            options.add(new VoucherOption(voucher, record, result.valid(),
                    result.valid() ? null : expiredOwn ? "Đã hết hạn" : result.message(), result.discountAmount(),
                    reachMin, reachDiscount));
        }
        Set<VoucherOption> recommended = new HashSet<>();
        bestOf(options, VoucherDiscountType::reducesGoods).ifPresent(recommended::add);
        bestOf(options, type -> type == VoucherDiscountType.FREE_SHIPPING).ifPresent(recommended::add);
        // a gift takes nothing off: the usable gift voucher expiring first is suggested
        options.stream().filter(VoucherOption::eligible)
                .filter(option -> option.voucher().discountTypeEnum() == VoucherDiscountType.GIFT)
                .min(Comparator.comparing((VoucherOption option) -> option.record() == null ? null : option.record().getExpiresAt(),
                        Comparator.nullsLast(Comparator.naturalOrder())))
                .ifPresent(recommended::add);

        return options.stream()
                .sorted(Comparator.comparing(VoucherOption::eligible).reversed()
                        .thenComparing(VoucherOption::discount, Comparator.reverseOrder())
                        .thenComparing(option -> !recommended.contains(option))
                        .thenComparing(option -> option.voucher().getCode()))
                .map(option -> {
                    Voucher voucher = option.voucher();
                    CustomerVoucher record = option.record();
                    VoucherGiftResponse gift = giftOf(voucher);
                    VoucherDiscountType.Group group = voucher.discountTypeEnum().group();
                    return new AvailableVoucherResponse(voucher.getVoucherId(),
                            record == null ? null : record.getCustomerVoucherId(), voucher.getCode(), voucher.getTitle(),
                            voucher.getDiscountType(), describe(voucher, gift),
                            VoucherDiscountCalculator.conditions(voucher), voucher.getIsCoupleOnly(),
                            record == null ? "public" : record.source(),
                            record == null ? null : milestoneName(milestoneNames, record),
                            record == null ? null : record.getExpiresAt(),
                            option.eligible(), option.reason(), option.discount(), recommended.contains(option),
                            option.minInvoiceValue(), option.discountIfReached(), VoucherDiscountCalculator.label(voucher),
                            group.getCode(), group.getLabel(), voucher.getChannel(), voucher.getFirstOrderOnly(), gift);
                })
                .toList();
    }

    /**
     * Every voucher running now (the "Đang chạy" of Quản lý voucher), not usable as listed here, each with why: shown at
     * the counter so the cashier sees them all. A private (milestone) voucher only works for a customer it was given
     * to; customerChosen = false: a customer must be chosen first (a voucher is used once per customer).
     */
    @Transactional(readOnly = true)
    public List<AvailableVoucherResponse> runningOptions(boolean customerChosen) {
        return voucherRepository.findRunning(now()).stream()
                .filter(voucher -> voucher.channelEnum().allows(VoucherChannel.POS))
                .map(voucher -> {
                    boolean isPublic = Boolean.TRUE.equals(voucher.getIsPublic());
                    // a chosen customer who cannot use a public voucher: first order already made, or used it before
                    String reason = !isPublic ? "Chỉ dùng được khi khách được cấp (cặp đôi đạt cột mốc)"
                            : !customerChosen ? "Chọn khách hàng để áp dụng"
                            : Boolean.TRUE.equals(voucher.getFirstOrderOnly()) ? "Chỉ dành cho đơn hàng đầu tiên của khách"
                            : "Khách đã dùng mã này";
                    VoucherGiftResponse gift = giftOf(voucher);
                    VoucherDiscountType.Group group = voucher.discountTypeEnum().group();
                    return new AvailableVoucherResponse(voucher.getVoucherId(), null, voucher.getCode(),
                            voucher.getTitle(), voucher.getDiscountType(), describe(voucher, gift),
                            VoucherDiscountCalculator.conditions(voucher), voucher.getIsCoupleOnly(),
                            isPublic ? "public" : "private", null, null, false, reason, BigDecimal.ZERO, false, null, null,
                            VoucherDiscountCalculator.label(voucher), group.getCode(), group.getLabel(), voucher.getChannel(),
                            voucher.getFirstOrderOnly(), gift);
                })
                .toList();
    }

    private record VoucherOption(Voucher voucher, CustomerVoucher record, boolean eligible, String reason,
                                 BigDecimal discount, BigDecimal minInvoiceValue, BigDecimal discountIfReached) {
    }

    /** The usable option of a kind that takes the most off this order (none when nothing is taken off). */
    private static Optional<VoucherOption> bestOf(List<VoucherOption> options, Predicate<VoucherDiscountType> kind) {
        return options.stream()
                .filter(VoucherOption::eligible)
                .filter(option -> option.discount().signum() > 0)
                .filter(option -> kind.test(option.voucher().discountTypeEnum()))
                .max(Comparator.comparing(VoucherOption::discount));
    }

    // ------------------------------------------------------------------ jobs

    /** Daily: available vouchers past their expiry date become expired. */
    public int expireOverdueVouchers() {
        int expired = customerVoucherRepository.expireOverdue(now());
        if (expired > 0) {
            log.info("{} customer vouchers expired", expired);
        }
        return expired;
    }

    /** Daily: one reminder per milestone voucher expiring within 3 days, to the owner and the couple partner. */
    public int remindExpiringMilestoneVouchers() {
        LocalDateTime now = now();
        int reminded = 0;
        for (CustomerVoucher record : customerVoucherRepository.findMilestoneVouchersExpiringBetween(now,
                now.plusDays(REMIND_BEFORE_DAYS))) {
            Long refId = record.getCustomerVoucherId().longValue();
            if (notificationRepository.existsByTypeAndRefTypeAndRefId(NotificationType.SYSTEM,
                    NotificationRefType.CUSTOMER_VOUCHER, refId)) {
                continue;
            }
            Set<Long> customerIds = new LinkedHashSet<>();
            customerIds.add(record.getCustomerId().longValue());
            if (record.getCoupleId() != null) {
                coupleRepository.findById(record.getCoupleId())
                        .filter(couple -> CoupleStatus.ACTIVE.is(couple.getStatus()))
                        .ifPresent(couple -> {
                            customerIds.add(couple.getOwnerCustomerId().longValue());
                            if (couple.getPartnerCustomerId() != null) {
                                customerIds.add(couple.getPartnerCustomerId().longValue());
                            }
                        });
            }
            Voucher voucher = record.getVoucher();
            String content = describe(voucher) + " - hết hạn ngày "
                    + record.getExpiresAt().format(DATE) + ". Dùng ngay kẻo lỡ!";
            for (CustomerProfile profile : customerProfileRepository.findAllById(customerIds)) {
                notificationService.notify(profile.getAccountId(), NotificationType.SYSTEM,
                        "Voucher " + voucher.getCode() + " sắp hết hạn", content,
                        NotificationRefType.CUSTOMER_VOUCHER, refId);
            }
            reminded++;
        }
        return reminded;
    }

    // ------------------------------------------------------------------ helpers

    private VoucherEligibility.Result evaluate(Voucher voucher, Integer customerId, CoupleContext couple,
                                               BigDecimal subtotal, BigDecimal shippingFee, LocalDateTime now,
                                               VoucherEligibility.Order order) {
        List<CustomerVoucher> owned = voucher == null ? List.of()
                : customerVoucherRepository.findOwnedOfVoucher(customerId, couple.coupleId(), voucher.getVoucherId());
        return VoucherEligibility.evaluate(new VoucherEligibility.Input(voucher, now, subtotal, shippingFee, customerId,
                couple.coupleId(), couple.hasPartner(), owned, order));
    }

    /** Channel of the order, first order and the units of the voucher's gift that can still be promised. */
    private VoucherEligibility.Order orderContext(Voucher voucher, VoucherChannel channel, boolean priorOrder) {
        return new VoucherEligibility.Order(channel, priorOrder, voucherGifts.available(voucher));
    }

    /** The customer already has an order (not cancelled / refunded), other than excludeInvoiceId. */
    private boolean hasPriorOrder(Integer customerId, Integer excludeInvoiceId) {
        return customerId != null && invoiceRepository.countOrdersOfCustomer(customerId.longValue(),
                excludeInvoiceId == null ? null : excludeInvoiceId.longValue()) > 0;
    }

    private static int giftQuantity(Voucher voucher) {
        return voucher.getGiftQuantity() == null ? 1 : voucher.getGiftQuantity();
    }

    /** The gift of a gift voucher (null for the others). */
    public VoucherGiftResponse giftOf(Voucher voucher) {
        return voucherGifts.of(voucher).map(gift -> new VoucherGiftResponse(gift.variantId(), gift.productId(),
                gift.name(), gift.sku(), gift.imageUrl(), gift.quantity(), gift.available())).orElse(null);
    }

    /**
     * The gift lines of the applied gift vouchers: the gift item at 0 ₫ ("Quà tặng" lines), added to the invoice before
     * its stock is checked, so its stock follows the invoice (held while pending, taken when confirmed or sold,
     * put back when cancelled).
     */
    public List<InvoiceDetail> giftLines(List<AppliedVoucher> applied) {
        List<InvoiceDetail> lines = new ArrayList<>();
        for (AppliedVoucher voucher : applied == null ? List.<AppliedVoucher>of() : applied) {
            if (!voucher.hasGift()) {
                continue;
            }
            ProductVariant variant = variantRepository.findById(voucher.giftVariantId().longValue())
                    .orElseThrow(() -> new ConflictException("Quà tặng của voucher " + voucher.code() + " không còn tồn tại"));
            lines.add(InvoiceDetail.builder()
                    .variant(variant)
                    .productNameSnapshot(truncate("Quà tặng: " + variant.getProduct().getProductName(), 200))
                    .skuSnapshot(variant.getSku())
                    .optionSnapshot("Quà tặng từ voucher " + voucher.code())
                    .quantity(voucher.giftQuantity())
                    .unitPrice(BigDecimal.ZERO)
                    .originalUnitPrice(BigDecimal.ZERO)
                    .lineTotal(BigDecimal.ZERO)
                    .isGift(true)
                    .build());
        }
        return lines;
    }

    private static String truncate(String value, int max) {
        return value.length() <= max ? value : value.substring(0, max);
    }

    /** A gift variant as shown with an applied voucher (null when the variant no longer exists). */
    public VoucherGiftResponse giftOfVariant(Integer variantId, int quantity) {
        return variantId == null ? null : voucherGifts.ofVariant(variantId, quantity).map(gift -> new VoucherGiftResponse(
                gift.variantId(), gift.productId(), gift.name(), gift.sku(), gift.imageUrl(), gift.quantity(),
                gift.available())).orElse(null);
    }

    /** What the customer sees, a gift voucher naming its gift. */
    public String describe(Voucher voucher) {
        return describe(voucher, giftOf(voucher));
    }

    private static String describe(Voucher voucher, VoucherGiftResponse gift) {
        return VoucherDiscountCalculator.describe(voucher, gift == null ? null : gift.name());
    }

    private CoupleContext coupleOf(Integer customerId) {
        return coupleRepository.findActiveCoupleOfCustomer(customerId)
                .map((Couple couple) -> new CoupleContext(couple.getCoupleId(), couple.getPartnerCustomerId() != null))
                .orElse(CoupleContext.NONE);
    }

    private Map<Integer, String> milestoneNames(List<CustomerVoucher> records) {
        Set<Integer> ids = records.stream().map(CustomerVoucher::getMilestoneId).filter(Objects::nonNull)
                .collect(Collectors.toSet());
        if (ids.isEmpty()) {
            return Map.of();
        }
        return milestoneRepository.findAllById(ids).stream()
                .collect(Collectors.toMap(Milestone::getMilestoneId, Milestone::getMilestoneName));
    }

    private static String milestoneName(Map<Integer, String> names, CustomerVoucher record) {
        return record.getMilestoneId() == null ? null : names.get(record.getMilestoneId());
    }

    private static String effectiveStatus(CustomerVoucher record, LocalDateTime now) {
        if (CustomerVoucherStatus.AVAILABLE.is(record.getStatus()) && record.getExpiresAt() != null
                && !record.getExpiresAt().isAfter(now)) {
            return CustomerVoucherStatus.EXPIRED.getCode();
        }
        return record.getStatus();
    }

    private MyVoucherResponse toMyVoucher(CustomerVoucher record, String status,
                                                 Map<Integer, String> milestoneNames, LocalDateTime now) {
        Voucher voucher = record.getVoucher();
        Long daysLeft = CustomerVoucherStatus.AVAILABLE.is(status) && record.getExpiresAt() != null
                ? ChronoUnit.DAYS.between(now.toLocalDate(), record.getExpiresAt().toLocalDate())
                : null;
        VoucherGiftResponse gift = giftOf(voucher);
        VoucherDiscountType.Group group = voucher.discountTypeEnum().group();
        return new MyVoucherResponse(record.getCustomerVoucherId(), voucher.getVoucherId(), voucher.getCode(),
                voucher.getTitle(), voucher.getDiscountType(), voucher.getDiscountValue(),
                voucher.getMaxDiscountAmount(), voucher.getMinInvoiceValue(),
                describe(voucher, gift), VoucherDiscountCalculator.conditions(voucher),
                voucher.getIsCoupleOnly(), record.getCoupleId() != null, record.source(),
                milestoneName(milestoneNames, record), status, record.getAssignedAt(), record.getExpiresAt(),
                record.getUsedAt(), daysLeft, VoucherDiscountCalculator.label(voucher), group.getCode(), group.getLabel(),
                voucher.getChannel(), voucher.getFirstOrderOnly(), gift);
    }

    /** Voucher codes are upper case without surrounding spaces. */
    public static String normalize(String code) {
        return code == null ? "" : code.trim().toUpperCase(Locale.ROOT);
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
    }
}
