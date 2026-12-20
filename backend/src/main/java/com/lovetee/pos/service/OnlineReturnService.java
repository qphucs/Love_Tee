package com.lovetee.pos.service;

import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.entity.InvoiceDetail;
import com.lovetee.checkout.entity.InvoiceHistory;
import com.lovetee.checkout.entity.InvoiceStatus;
import com.lovetee.checkout.repository.InvoiceHistoryRepository;
import com.lovetee.checkout.repository.InvoiceRepository;
import com.lovetee.checkout.service.InvoiceWalletPayments;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.inventory.entity.StockMovementType;
import com.lovetee.inventory.service.InventoryService;
import com.lovetee.notification.entity.NotificationRefType;
import com.lovetee.notification.entity.NotificationType;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.pos.dto.PosReturnDtos.OnlineReturnRequest;
import com.lovetee.pos.dto.PosReturnDtos.OnlineReturnable;
import com.lovetee.pos.dto.PosReturnDtos.OnlineReturnableLine;
import com.lovetee.pos.dto.PosReturnDtos.ReturnLineRequest;
import com.lovetee.pos.dto.PosReturnDtos.ReturnView;
import com.lovetee.pos.entity.PosReturn;
import com.lovetee.pos.entity.PosReturnLine;
import com.lovetee.pos.repository.PosReturnRepository;
import com.lovetee.product.repository.ProductVariantRepository;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.staff.StaffAccessService;
import com.lovetee.staff.StaffAccessService.StaffMember;
import com.lovetee.voucher.service.VoucherService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.*;

/**
 * Returns of online orders, item by item (admin, when the goods are back at the shop). Within RETURN_DAYS of the
 * delivery. Each unit is worth its price plus its share of the custom print fee, minus its share of the discount; the
 * last units take whatever is left so the returns add up to what was paid for the goods. The shipping fee is given back
 * once when the shop was at fault. Custom-printed shirts come back only when the shop was at fault. Defective units are
 * disposed, the others go back to stock. The money goes to the wallet or to the customer's bank (refund slip).
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class OnlineReturnService {

    /** Days after the delivery during which an online order may come back (same as the counter). */
    public static final int RETURN_DAYS = PosReturnService.RETURN_DAYS;

    private final InvoiceRepository invoiceRepository;
    private final InvoiceHistoryRepository historyRepository;
    private final PosReturnRepository returnRepository;
    private final PosReturnService posReturnService;
    private final StaffAccessService staffAccessService;
    private final InventoryService inventoryService;
    private final ProductVariantRepository variantRepository;
    private final VoucherService voucherService;
    private final InvoiceWalletPayments walletPayments;
    private final CustomerProfileRepository customerProfileRepository;
    private final NotificationService notificationService;
    private final com.lovetee.returnrequest.ReturnRequestRepository returnRequests;
    private final Clock clock;

    @Transactional(readOnly = true)
    public OnlineReturnable returnable(Long invoiceId) {
        Invoice invoice = invoiceRepository.findById(invoiceId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy hoá đơn #" + invoiceId));
        return view(invoice);
    }

    /**
     * How a return made at the counter is paid back (instead of the wallet / verified-account instruction of the admin
     * screen): cash from the drawer of the open shift, or a transfer to the account the customer gave (slip pending).
     */
    public record CounterRefund(Integer shiftId, String method, String bankName, String accountNumber, String accountHolder) {
    }

    public OnlineReturnable createReturn(AuthenticatedUser user, Long invoiceId, OnlineReturnRequest request) {
        StaffMember member = staffAccessService.memberOf(user);
        if (!member.isAdmin()) {
            throw new com.lovetee.common.exception.ForbiddenException("Chỉ quản trị viên được nhận trả hàng đơn online");
        }
        if (member.staffId() == null) {
            throw new ConflictException("Tài khoản quản trị chưa có hồ sơ nhân viên để ghi phiếu trả");
        }
        return apply(user, member.staffId(), invoiceId, request, null).returnable();
    }

    /** An online order brought back to the counter (approved counter request): paid in cash or by transfer. */
    public CounterOutcome createCounterReturn(AuthenticatedUser user, Integer staffId, Long invoiceId, OnlineReturnRequest request,
                                              CounterRefund refund) {
        return apply(user, staffId, invoiceId, request, Objects.requireNonNull(refund));
    }

    public record CounterOutcome(OnlineReturnable returnable, PosReturn posReturn) {
    }

    private CounterOutcome apply(AuthenticatedUser user, Integer staffId, Long invoiceId, OnlineReturnRequest request,
                                 CounterRefund counter) {
        // the invoice row is locked: two returns of the same order never count the same units twice
        Invoice invoice = invoiceRepository.findForUpdate(invoiceId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy hoá đơn #" + invoiceId));
        String refused = refusal(invoice);
        if (refused != null) {
            throw new ConflictException(refused);
        }

        Map<Long, Integer> returned = posReturnService.returnedQuantities(invoice);
        Map<Long, InvoiceDetail> details = new HashMap<>();
        invoice.getDetails().forEach(detail -> details.put(detail.getInvoiceDetailId(), detail));
        Map<Long, Integer> asked = new TreeMap<>();
        Set<Long> defective = new HashSet<>();
        for (ReturnLineRequest line : request.getLines()) {
            if (!details.containsKey(line.getInvoiceDetailId())) {
                throw new BadRequestException("Dòng #" + line.getInvoiceDetailId() + " không thuộc đơn " + invoice.getInvoiceCode());
            }
            asked.merge(line.getInvoiceDetailId(), line.getQuantity(), Integer::sum);
            if (line.isDefective()) {
                defective.add(line.getInvoiceDetailId());
            }
        }

        if (request.isRefundShipping() && !request.isShopFault()) {
            throw new BadRequestException("Chỉ hoàn phí ship khi lỗi do shop");
        }
        Pricing pricing = pricing(invoice);
        PosReturn posReturn = PosReturn.builder()
                .invoiceId(invoice.getInvoiceId().intValue())
                .staffId(staffId)
                .shiftId(counter == null ? null : counter.shiftId())
                .reason(request.getReason().trim())
                .shopFault(request.isShopFault())
                .createdByAccountId(user.accountId())
                .createdAt(now())
                .build();
        BigDecimal goods = BigDecimal.ZERO;
        boolean everything = true;
        for (InvoiceDetail detail : invoice.getDetails()) {
            int left = detail.getQuantity() - returned.getOrDefault(detail.getInvoiceDetailId(), 0);
            int quantity = asked.getOrDefault(detail.getInvoiceDetailId(), 0);
            if (quantity > left) {
                throw new ConflictException(String.format("%s: chỉ còn trả được %d (đã giao %d, đã trả %d)",
                        detail.getSkuSnapshot(), left, detail.getQuantity(), detail.getQuantity() - left));
            }
            everything &= quantity == left;
            if (quantity == 0) {
                continue;
            }
            if (detail.getVariant() == null) {
                throw new ConflictException(detail.getProductNameSnapshot()
                        + ": dòng này không gắn mã hàng trong kho, không nhận trả theo món (xử lý riêng với khách)");
            }
            if (custom(detail) && !request.isShopFault()) {
                throw new ConflictException(detail.getProductNameSnapshot()
                        + ": áo in riêng chỉ nhận trả khi lỗi do shop (sai mẫu, in lỗi). Tick \"Lỗi do shop\" nếu đúng.");
            }
            BigDecimal lineValue = pricing.unitValue(detail).multiply(BigDecimal.valueOf(quantity)).setScale(0, RoundingMode.HALF_UP);
            goods = goods.add(lineValue);
            posReturn.addLine(PosReturnLine.builder()
                    .invoiceDetailId(detail.getInvoiceDetailId())
                    .variantId(detail.getVariant().getVariantId().intValue())
                    .quantity(quantity)
                    .returnedValue(lineValue)
                    .build());
        }
        if (posReturn.getLines().isEmpty()) {
            throw new BadRequestException("Chọn ít nhất một món khách trả");
        }
        posReturnService.requireGiftsBack(invoice, returned, asked);

        List<PosReturn> earlier = returnRepository.findByInvoiceIdOrderByReturnIdAsc(invoice.getInvoiceId().intValue());
        BigDecimal goodsBack = earlier.stream().map(item -> item.getReturnedValue().subtract(shipping(item)))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal goodsLeft = pricing.goodsPaid().subtract(goodsBack).max(BigDecimal.ZERO);
        // the last units: whatever is left of the goods, so the returns add up to what was paid for them exactly
        goods = everything ? goodsLeft : goods.min(goodsLeft);
        boolean shippingBack = earlier.stream().anyMatch(item -> shipping(item).signum() > 0);
        BigDecimal shipping = request.isRefundShipping() && !shippingBack ? nz(invoice.getShippingFee()) : BigDecimal.ZERO;
        BigDecimal value = goods.add(shipping);
        if (value.signum() <= 0) {
            throw new ConflictException("Đơn này không còn giá trị để hoàn");
        }

        InvoiceWalletPayments.GivenBack given = counter == null
                ? walletPayments.refundReturn(invoice, value,
                        // an online return always pays back into the customer's wallet; they withdraw to a bank from there
                        new InvoiceWalletPayments.RefundInstruction(InvoiceWalletPayments.WALLET, null, null),
                        "Trả hàng: " + posReturn.getReason(), user.accountId())
                : counterRefund(invoice, value, counter, "Trả hàng tại quầy: " + posReturn.getReason(), user.accountId());
        posReturn.setReturnedValue(value);
        posReturn.setRefundAmount(value);
        posReturn.setRefundMethod(given.slip().getMethod());
        posReturn.setShippingRefund(shipping);
        posReturn.setRefundId(given.slip().getRefundId());
        PosReturn saved = returnRepository.saveAndFlush(posReturn);

        for (PosReturnLine line : saved.getLines()) {
            inventoryService.change(line.getVariantId(), line.getQuantity(), StockMovementType.POS_RETURN,
                    "Khách trả hàng online " + saved.getReturnCode() + " (đơn " + invoice.getInvoiceCode() + ")",
                    invoice.getInvoiceId().intValue(), user.accountId());
            if (defective.contains(line.getInvoiceDetailId())) {
                inventoryService.change(line.getVariantId(), -line.getQuantity(), StockMovementType.DISPOSE,
                        "Hàng lỗi khách trả " + saved.getReturnCode() + " (" + saved.getReason() + ")",
                        invoice.getInvoiceId().intValue(), user.accountId());
                continue;
            }
            boolean sellable = variantRepository.findById(line.getVariantId().longValue())
                    .map(variant -> Boolean.TRUE.equals(variant.getIsActive()) && variant.getProduct() != null
                            && Boolean.TRUE.equals(variant.getProduct().getIsActive()))
                    .orElse(false);
            if (!sellable) {
                inventoryService.change(line.getVariantId(), -line.getQuantity(), StockMovementType.DISCONTINUE,
                        "Hàng trả " + saved.getReturnCode() + " thuộc sản phẩm đã ngừng kinh doanh",
                        invoice.getInvoiceId().intValue(), user.accountId());
            }
        }
        // the customer's open request is answered by this return
        returnRequests.findByInvoiceIdOrderByRequestIdDesc(invoice.getInvoiceId().intValue()).stream()
                .filter(open -> "approved".equals(open.getStatus()) || "pending".equals(open.getStatus()))
                .forEach(open -> {
                    open.setStatus("completed");
                    open.setReturnId(saved.getReturnId());
                    returnRequests.save(open);
                });
        if (everything) {
            voucherService.releaseVouchersOfInvoice(invoice.getInvoiceId().intValue());
        }
        int units = saved.getLines().stream().mapToInt(PosReturnLine::getQuantity).sum();
        String note = "Trả hàng " + saved.getReturnCode() + ": " + units + " món" + (shipping.signum() > 0 ? " + phí ship" : "")
                + ", " + given.sentence() + ". Lý do: " + saved.getReason();
        historyRepository.save(InvoiceHistory.builder()
                .invoiceId(invoice.getInvoiceId())
                .statusFrom(invoice.getInvoiceStatus())
                .statusTo(invoice.getInvoiceStatus())
                .updatedByAccountId(user.accountId())
                .note(note.length() > 500 ? note.substring(0, 500) : note)
                .createdAt(now())
                .build());
        Integer accountId = invoice.getCustomerId() == null ? null
                : customerProfileRepository.findById(invoice.getCustomerId()).map(profile -> profile.getAccountId()).orElse(null);
        notificationService.notify(accountId, NotificationType.INVOICE_STATUS,
                "wallet".equals(given.slip().getMethod())
                        ? "Đã cộng " + com.lovetee.common.util.MoneyFormat.vnd(given.slip().getAmount()) + " vào Ví LoveTee (đơn "
                                + invoice.getInvoiceCode() + ")"
                        : "Shop đã nhận hàng trả của đơn " + invoice.getInvoiceCode(),
                "Shop " + given.sentence() + " cho " + units + " món bạn trả.", NotificationRefType.INVOICE, invoice.getInvoiceId());
        log.info("Online return {} of {} by account {}: goods {}, shipping {}, {}", saved.getReturnCode(), invoice.getInvoiceCode(),
                user.accountId(), goods, shipping, given.slip().getMethod());
        return new CounterOutcome(view(invoice), saved);
    }

    private InvoiceWalletPayments.GivenBack counterRefund(Invoice invoice, BigDecimal amount, CounterRefund counter, String reason,
                                                          Integer actorAccountId) {
        if ("cash".equals(counter.method())) {
            if (counter.shiftId() == null) {
                throw new ConflictException("Mở ca bán hàng trước khi trả tiền mặt cho khách");
            }
            return walletPayments.refundCash(invoice, amount, reason, actorAccountId);
        }
        if (!"bank_transfer".equals(counter.method())) {
            throw new BadRequestException("Hoàn tại quầy bằng tiền mặt hoặc chuyển khoản");
        }
        var slip = walletPayments.recordCounterTransfer(invoice, amount, counter.bankName(), counter.accountNumber(),
                counter.accountHolder(), reason, actorAccountId);
        return new InvoiceWalletPayments.GivenBack(slip, "hoàn " + com.lovetee.common.util.MoneyFormat.vnd(amount) + " về "
                + counter.bankName() + " – phiếu " + slip.getRefundCode() + " chờ shop chuyển khoản");
    }

    // ---------------------------------------------------------------- helpers

    /** What the customer paid for the goods (without shipping) and the price base it is shared on. */
    record Pricing(BigDecimal goodsPaid, BigDecimal factor, BigDecimal customFee, BigDecimal customSubtotal) {

        /** One unit: its price + its share of the print fee, times the part of the price really paid. */
        BigDecimal unitValue(InvoiceDetail detail) {
            BigDecimal base = detail.getUnitPrice();
            if (custom(detail) && customSubtotal.signum() > 0) {
                base = base.add(customFee.multiply(detail.getUnitPrice()).divide(customSubtotal, 10, RoundingMode.HALF_UP));
            }
            return base.multiply(factor);
        }
    }

    static Pricing pricing(Invoice invoice) {
        BigDecimal customFee = nz(invoice.getCustomizationFee());
        BigDecimal customSubtotal = invoice.getDetails().stream().filter(OnlineReturnService::custom)
                .map(detail -> detail.getUnitPrice().multiply(BigDecimal.valueOf(detail.getQuantity())))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        if (customSubtotal.signum() == 0) {
            customFee = BigDecimal.ZERO; // a fee with no custom line to carry it stays with the order
        }
        BigDecimal goodsPaid = invoice.getGrandTotal().subtract(nz(invoice.getShippingFee())).max(BigDecimal.ZERO);
        BigDecimal base = nz(invoice.getSubtotalAmount()).add(customFee);
        BigDecimal factor = base.signum() <= 0 ? BigDecimal.ONE
                : goodsPaid.divide(base, 10, RoundingMode.HALF_UP).min(BigDecimal.ONE);
        return new Pricing(goodsPaid, factor, customFee, customSubtotal);
    }

    static boolean custom(InvoiceDetail detail) {
        return detail.getCustomRequestId() != null || detail.getCustomRequestItemId() != null;
    }

    private OnlineReturnable view(Invoice invoice) {
        Map<Long, Integer> returned = posReturnService.returnedQuantities(invoice);
        Pricing pricing = pricing(invoice);
        List<OnlineReturnableLine> lines = invoice.getDetails().stream().map(detail -> {
            int back = returned.getOrDefault(detail.getInvoiceDetailId(), 0);
            return new OnlineReturnableLine(detail.getInvoiceDetailId(),
                    detail.getVariant() == null ? null : detail.getVariant().getVariantId().intValue(),
                    detail.getProductNameSnapshot(), detail.getSkuSnapshot(), detail.getOptionSnapshot(), detail.getQuantity(),
                    back, detail.getQuantity() - back, custom(detail), detail.gift(), detail.getUnitPrice(),
                    pricing.unitValue(detail).setScale(0, RoundingMode.HALF_UP));
        }).toList();
        List<PosReturn> earlier = returnRepository.findByInvoiceIdOrderByReturnIdAsc(invoice.getInvoiceId().intValue());
        BigDecimal already = earlier.stream().map(PosReturn::getReturnedValue).reduce(BigDecimal.ZERO, BigDecimal::add);
        List<ReturnView> returns = posReturnService.returnsOfInvoice(invoice);
        String refused = refusal(invoice);
        return new OnlineReturnable(invoice.getInvoiceId(), invoice.getInvoiceCode(), invoice.getCustomerId(),
                invoice.getBuyerName(), invoice.getCompletedAt(), deadline(invoice), refused == null, refused,
                invoice.getGrandTotal(), nz(invoice.getShippingFee()), earlier.stream().anyMatch(item -> shipping(item).signum() > 0),
                already, lines, returns);
    }

    /** Why the order cannot come back now, or null. */
    private String refusal(Invoice invoice) {
        if (invoice.isPos()) {
            return "Hoá đơn tại quầy đổi / trả ở màn Đổi / trả của quầy";
        }
        if (!InvoiceStatus.COMPLETED.getCode().equals(invoice.getInvoiceStatus())) {
            return "Chỉ nhận trả hàng của đơn đã giao thành công";
        }
        LocalDateTime deadline = deadline(invoice);
        if (deadline == null) {
            return "Không xác định được ngày giao của đơn này";
        }
        // a request the shop approved was sent in time: the goods may arrive after the deadline
        if (now().isAfter(deadline)
                && !returnRequests.existsByInvoiceIdAndStatus(invoice.getInvoiceId().intValue(), "approved")) {
            return "Đã quá " + RETURN_DAYS + " ngày kể từ khi giao, không còn nhận trả hàng";
        }
        boolean allBack = invoice.getDetails().stream().allMatch(detail ->
                posReturnService.returnedQuantities(invoice).getOrDefault(detail.getInvoiceDetailId(), 0) >= detail.getQuantity());
        if (allBack) {
            return "Khách đã trả hết hàng của đơn này";
        }
        return null;
    }

    private static LocalDateTime deadline(Invoice invoice) {
        return invoice.getCompletedAt() == null ? null : invoice.getCompletedAt().plusDays(RETURN_DAYS);
    }

    private static BigDecimal shipping(PosReturn item) {
        return item.getShippingRefund() == null ? BigDecimal.ZERO : item.getShippingRefund();
    }

    private static BigDecimal nz(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value;
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
    }
}
