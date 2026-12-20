package com.lovetee.pos.service;

import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.entity.InvoiceDetail;
import com.lovetee.checkout.entity.InvoiceStatus;
import com.lovetee.checkout.repository.InvoiceRepository;
import com.lovetee.checkout.service.ShopInvoiceService;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.util.MoneyFormat;
import com.lovetee.inventory.entity.StockMovementType;
import com.lovetee.inventory.service.InventoryService;
import com.lovetee.pos.dto.PosDtos;
import com.lovetee.pos.dto.PosDtos.OrderRequest;
import com.lovetee.pos.dto.PosReturnDtos.*;
import com.lovetee.pos.entity.PosReturn;
import com.lovetee.pos.entity.PosReturnLine;
import com.lovetee.pos.repository.PosReturnRepository;
import com.lovetee.product.repository.ProductVariantRepository;
import com.lovetee.voucher.entity.InvoiceVoucher;
import com.lovetee.voucher.entity.Voucher;
import com.lovetee.voucher.repository.InvoiceVoucherRepository;
import com.lovetee.voucher.service.VoucherService;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.staff.StaffAccessService;
import com.lovetee.staff.StaffAccessService.StaffMember;
import com.lovetee.staff.StaffProfileRepository;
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
 * Returns and exchanges at the counter (đổi / trả hàng), on counter invoices completed less than RETURN_DAYS ago:
 * <ul>
 *   <li>some units of some lines come back to stock (pos_return), never more than sold minus already returned;</li>
 *   <li>their value is what the customer paid for them: price x quantity minus their share of the invoice discount
 *       (the last return of an invoice takes what is left, so the returns add up to the invoice total exactly);</li>
 *   <li>a return gives that value back (cash or bank transfer);</li>
 *   <li>an exchange sells the new goods on a new invoice paid first by that value ('exchange', no money); the customer
 *       pays the rest, or gets the difference back when the new goods cost less.</li>
 * </ul>
 * Everything in one transaction. An invoice with returns is not refunded as a whole any
 * more (the remaining goods are returned here).
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class PosReturnService {

    /** Goods may come back this many days after the sale. */
    public static final int RETURN_DAYS = 7;
    private static final Set<String> REFUND_METHODS = Set.of("cash", "bank_transfer");

    private final InvoiceRepository invoiceRepository;
    private final PosReturnRepository returnRepository;
    private final StaffAccessService staffAccessService;
    private final StaffProfileRepository staffProfileRepository;
    private final InventoryService inventoryService;
    private final ProductVariantRepository variantRepository;
    private final InvoiceVoucherRepository invoiceVoucherRepository;
    private final VoucherService voucherService;
    private final PosService posService;
    private final ShopInvoiceService shopInvoiceService;
    private final PosShiftService shiftService;
    private final com.lovetee.checkout.service.InvoiceWalletPayments walletPayments;
    private final com.lovetee.returnrequest.ReturnRequestRepository returnRequests;
    private final Clock clock;

    /** The invoice with what can still be given back (by its code, as typed or scanned from the receipt). */
    @Transactional(readOnly = true)
    public ReturnableInvoice returnable(AuthenticatedUser user, String invoiceCode) {
        staffAccessService.sellerOf(user);
        Invoice invoice = invoiceRepository.findByInvoiceCode(invoiceCode == null ? "" : invoiceCode.trim().toUpperCase(Locale.ROOT))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy hoá đơn " + invoiceCode));
        return view(invoice);
    }

    public ReturnResult createReturn(AuthenticatedUser user, ReturnRequest request) {
        StaffMember seller = staffAccessService.sellerOf(user);
        // a cash refund leaves the drawer of the seller's open shift (even for an invoice sold in an earlier shift)
        Integer shiftId = shiftService.requireOpenShift(seller.staffId(), "đổi / trả hàng").getShiftId();
        // the invoice row is locked: two returns of the same invoice never count the same units twice
        Invoice invoice = invoiceRepository.findForUpdate(request.getInvoiceId())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy hoá đơn #" + request.getInvoiceId()));
        String refused = refusal(invoice);
        if (refused != null) {
            throw new ConflictException(refused);
        }

        Map<Long, Integer> returned = returnedQuantities(invoice);
        Map<Long, InvoiceDetail> details = new HashMap<>();
        invoice.getDetails().forEach(detail -> details.put(detail.getInvoiceDetailId(), detail));
        Map<Long, Integer> asked = new TreeMap<>();
        Set<Long> defective = new HashSet<>(); // lines whose units are torn / dirty: disposed, not sold again
        for (ReturnLineRequest line : request.getLines()) {
            asked.merge(line.getInvoiceDetailId(), line.getQuantity(), Integer::sum);
            if (line.isDefective()) {
                defective.add(line.getInvoiceDetailId());
            }
        }

        BigDecimal factor = discountFactor(invoice);
        PosReturn posReturn = PosReturn.builder()
                .invoiceId(invoice.getInvoiceId().intValue())
                .shiftId(shiftId)
                .staffId(seller.staffId())
                .reason(request.getReason().trim())
                .createdByAccountId(user.accountId())
                .createdAt(now())
                .build();
        BigDecimal value = BigDecimal.ZERO;
        boolean everything = true;
        for (InvoiceDetail detail : invoice.getDetails()) {
            int left = detail.getQuantity() - returned.getOrDefault(detail.getInvoiceDetailId(), 0);
            int quantity = asked.getOrDefault(detail.getInvoiceDetailId(), 0);
            if (quantity > left) {
                throw new ConflictException(String.format("%s: chỉ còn trả được %d (đã bán %d, đã trả %d)",
                        detail.getSkuSnapshot(), left, detail.getQuantity(), detail.getQuantity() - left));
            }
            everything &= quantity == left;
            if (quantity == 0) {
                continue;
            }
            if (detail.getVariant() == null) {
                throw new ConflictException(detail.getProductNameSnapshot() + ": dòng này không đổi / trả tại quầy");
            }
            BigDecimal lineValue = unitValue(detail, factor).multiply(BigDecimal.valueOf(quantity)).setScale(0, RoundingMode.HALF_UP);
            value = value.add(lineValue);
            posReturn.addLine(PosReturnLine.builder()
                    .invoiceDetailId(detail.getInvoiceDetailId())
                    .variantId(detail.getVariant().getVariantId().intValue())
                    .quantity(quantity)
                    .returnedValue(lineValue)
                    .build());
        }
        asked.keySet().stream().filter(id -> !details.containsKey(id)).findFirst().ifPresent(id -> {
            throw new BadRequestException("Dòng #" + id + " không thuộc hoá đơn " + invoice.getInvoiceCode());
        });
        if (posReturn.getLines().isEmpty()) {
            throw new BadRequestException("Chọn ít nhất một món khách trả");
        }
        requireGiftsBack(invoice, returned, asked);
        BigDecimal alreadyReturned = alreadyReturned(invoice);
        if (everything) {
            // the last units: whatever is left of the invoice, so the returns add up to its total exactly
            value = invoice.getGrandTotal().subtract(alreadyReturned).max(BigDecimal.ZERO);
        }
        value = value.min(invoice.getGrandTotal().subtract(alreadyReturned));

        // exchange: the new goods on a new invoice of the same customer, paid first by the goods given back
        Invoice exchange = null;
        if (request.getExchangeItems() != null && !request.getExchangeItems().isEmpty()) {
            OrderRequest order = new OrderRequest();
            // the exchange invoice names its buyer too: the sale's customer, or the one chosen for an old walk-in sale
            order.setCustomerId(invoice.getCustomerId() != null ? invoice.getCustomerId() : request.getCustomerId());
            order.setItems(request.getExchangeItems());
            order.setPayments(request.getPayments());
            order.setConfirmReserved(request.isConfirmReserved());
            order.setNote("Đổi hàng từ hoá đơn " + invoice.getInvoiceCode());
            if (request.isDifferenceInCash() && (order.getPayments() == null || order.getPayments().isEmpty())) {
                // the exchange costs more at today's prices: the customer pays exactly the difference in cash
                BigDecimal difference = posService.quote(user, order).total().subtract(value);
                if (difference.signum() > 0) {
                    PosDtos.PaymentLine cash = new PosDtos.PaymentLine();
                    cash.setMethod("cash");
                    cash.setAmount(difference);
                    cash.setCashGiven(difference);
                    cash.setNote("Khách trả thêm khi đổi hàng");
                    order.setPayments(List.of(cash));
                }
            }
            exchange = posService.checkout(user, order, value);
        }
        BigDecimal used = exchange == null ? BigDecimal.ZERO : value.min(exchange.getGrandTotal());
        BigDecimal refund = value.subtract(used);
        String method = request.getRefundMethod() == null ? null : request.getRefundMethod().trim().toLowerCase(Locale.ROOT);
        if (refund.signum() > 0 && !REFUND_METHODS.contains(method == null ? "" : method)) {
            throw new BadRequestException("Chọn cách hoàn " + MoneyFormat.vnd(refund) + " cho khách: tiền mặt hoặc chuyển khoản");
        }
        boolean byTransfer = refund.signum() > 0 && "bank_transfer".equals(method);
        String bankName = trimmed(request.getRefundBankName());
        String accountNumber = trimmed(request.getRefundAccountNumber()).replace(" ", "");
        String accountHolder = trimmed(request.getRefundAccountHolder()).toUpperCase(Locale.ROOT);
        if (byTransfer && (bankName.isEmpty() || accountHolder.isEmpty() || !accountNumber.matches("\\d{6,20}"))) {
            throw new BadRequestException("Nhập tên ngân hàng, số tài khoản (6–20 chữ số) và tên chủ tài khoản nhận tiền hoàn");
        }
        posReturn.setReturnedValue(value);
        posReturn.setRefundAmount(refund);
        posReturn.setRefundMethod(refund.signum() > 0 ? method : null);
        posReturn.setExchangeInvoiceId(exchange == null ? null : exchange.getInvoiceId().intValue());
        if (value.signum() <= 0) {
            throw new ConflictException("Hoá đơn này không còn giá trị để trả");
        }
        if (byTransfer) {
            posReturn.setRefundId(walletPayments.recordCounterTransfer(invoice, refund, bankName, accountNumber, accountHolder,
                    "Trả hàng tại quầy: " + posReturn.getReason(), user.accountId()).getRefundId());
        }
        PosReturn saved = returnRepository.saveAndFlush(posReturn);

        for (PosReturnLine line : saved.getLines()) {
            String reason = "Khách trả hàng " + saved.getReturnCode() + " (hoá đơn " + invoice.getInvoiceCode() + ")";
            inventoryService.change(line.getVariantId(), line.getQuantity(), StockMovementType.POS_RETURN, reason,
                    invoice.getInvoiceId().intValue(), user.accountId());
            if (defective.contains(line.getInvoiceDetailId())) {
                // back in the ledger, then out at once: a torn / dirty item is never counted as stock to sell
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
                        "Hàng trả " + saved.getReturnCode() + " thuộc sản phẩm đã ngừng kinh doanh", invoice.getInvoiceId().intValue(),
                        user.accountId());
            }
        }
        if (everything) {
            // the whole sale is back: its vouchers return to their owners, like a refunded online order
            voucherService.releaseVouchersOfInvoice(invoice.getInvoiceId().intValue());
        }
        log.info("Return {} of invoice {} by staff {}: value {}, refund {} {}, exchange {}", saved.getReturnCode(),
                invoice.getInvoiceCode(), seller.staffId(), value, refund, method,
                exchange == null ? "-" : exchange.getInvoiceCode());
        return new ReturnResult(returnView(saved, invoice, Map.of(seller.staffId(), seller.staffName())),
                exchange == null ? null : shopInvoiceService.toDetail(exchange, seller.isAdmin()));
    }

    private static String trimmed(String value) {
        return value == null ? "" : value.trim();
    }

    /**
     * A gift came with the sale because the goods reached the gift voucher's minimum: when the goods kept after this
     * return fall below it (or nothing is kept), the gift has to come back too (all its units still with the customer).
     */
    public void requireGiftsBack(Invoice invoice, Map<Long, Integer> returned, Map<Long, Integer> asked) {
        List<InvoiceDetail> gifts = invoice.getDetails().stream().filter(InvoiceDetail::gift).toList();
        if (gifts.isEmpty()) {
            return;
        }
        BigDecimal kept = BigDecimal.ZERO;
        for (InvoiceDetail detail : invoice.getDetails()) {
            if (detail.gift()) {
                continue;
            }
            int left = detail.getQuantity() - returned.getOrDefault(detail.getInvoiceDetailId(), 0)
                    - asked.getOrDefault(detail.getInvoiceDetailId(), 0);
            kept = kept.add(detail.getUnitPrice().multiply(BigDecimal.valueOf(Math.max(0, left))));
        }
        Map<Integer, Voucher> giftVouchers = new HashMap<>();
        for (InvoiceVoucher used : invoiceVoucherRepository.findByInvoiceId(invoice.getInvoiceId().intValue())) {
            Voucher voucher = used.getVoucher();
            if (voucher != null && voucher.getGiftVariantId() != null) {
                giftVouchers.put(voucher.getGiftVariantId(), voucher);
            }
        }
        for (InvoiceDetail gift : gifts) {
            int left = gift.getQuantity() - returned.getOrDefault(gift.getInvoiceDetailId(), 0);
            int back = asked.getOrDefault(gift.getInvoiceDetailId(), 0);
            if (gift.getVariant() == null || left == 0 || back == left) {
                continue;
            }
            Voucher voucher = giftVouchers.get(gift.getVariant().getVariantId().intValue());
            BigDecimal minimum = voucher == null || voucher.getMinInvoiceValue() == null ? BigDecimal.ZERO
                    : voucher.getMinInvoiceValue();
            if (kept.signum() == 0 || kept.compareTo(minimum) < 0) {
                throw new ConflictException(String.format(
                        "Hàng khách giữ lại còn %s, dưới mức %s để được quà của voucher %s: cần trả kèm %d %s",
                        MoneyFormat.vnd(kept), MoneyFormat.vnd(minimum), voucher == null ? "quà tặng" : voucher.getCode(),
                        left, gift.getProductNameSnapshot()));
            }
        }
    }

    /** What can still come back of a counter invoice (the counter return request screen). */
    @Transactional(readOnly = true)
    public ReturnableInvoice returnableOf(Invoice invoice) {
        return view(invoice);
    }

    /** The returns of an invoice (shown in its detail and on the return screen). */
    @Transactional(readOnly = true)
    public List<ReturnView> returnsOf(Invoice invoice) {
        return returnsOfInvoice(invoice);
    }

    List<ReturnView> returnsOfInvoice(Invoice invoice) {
        List<PosReturn> returns = returnRepository.findByInvoiceIdOrderByReturnIdAsc(invoice.getInvoiceId().intValue());
        Map<Integer, String> names = new HashMap<>();
        staffProfileRepository.findAllById(returns.stream().map(PosReturn::getStaffId).toList())
                .forEach(profile -> names.put(profile.getStaffId(), profile.getFullName()));
        return returns.stream().map(item -> returnView(item, invoice, names)).toList();
    }

    // ---------------------------------------------------------------- helpers

    private ReturnableInvoice view(Invoice invoice) {
        Map<Long, Integer> returned = returnedQuantities(invoice);
        BigDecimal factor = discountFactor(invoice);
        List<ReturnableLine> lines = invoice.getDetails().stream().map(detail -> {
            int back = returned.getOrDefault(detail.getInvoiceDetailId(), 0);
            return new ReturnableLine(detail.getInvoiceDetailId(),
                    detail.getVariant() == null ? null : detail.getVariant().getVariantId().intValue(),
                    detail.getProductNameSnapshot(), detail.getSkuSnapshot(), detail.getOptionSnapshot(), detail.getQuantity(),
                    back, detail.getVariant() == null ? 0 : detail.getQuantity() - back, detail.getUnitPrice(),
                    unitValue(detail, factor).setScale(0, RoundingMode.HALF_UP));
        }).toList();
        String refused = refusal(invoice);
        return new ReturnableInvoice(invoice.getInvoiceId(), invoice.getInvoiceCode(), invoice.getCustomerId(),
                invoice.getBuyerName(), completedAt(invoice), deadline(invoice), refused == null, refused,
                invoice.getGrandTotal(), alreadyReturned(invoice), lines, returnsOf(invoice));
    }

    /** Why the invoice cannot be returned at the counter, or null. */
    private String refusal(Invoice invoice) {
        if (!invoice.isPos()) {
            return "Chỉ đổi / trả tại quầy cho hoá đơn bán tại quầy (đơn online đổi trả theo quy trình online)";
        }
        if (!InvoiceStatus.COMPLETED.getCode().equals(invoice.getInvoiceStatus())) {
            return "Hoá đơn " + invoice.getInvoiceCode() + " không ở trạng thái hoàn thành (đã huỷ hoặc đã hoàn tiền)";
        }
        // one exchange per purchase: neither the invoice already exchanged nor the invoice of the new goods comes back
        if (returnRepository.existsByInvoiceId(invoice.getInvoiceId().intValue())) {
            return "Hoá đơn " + invoice.getInvoiceCode() + " đã đổi hàng một lần, không đổi / trả thêm";
        }
        if (returnRepository.existsByExchangeInvoiceId(invoice.getInvoiceId().intValue())) {
            return "Đây là hoá đơn của hàng đã đổi, không đổi / trả thêm";
        }
        // a request the admin approved was sent in time: it may be completed after the deadline
        if (now().isAfter(deadline(invoice))
                && !returnRequests.existsByInvoiceIdAndStatus(invoice.getInvoiceId().intValue(), "approved")) {
            return "Đã quá hạn đổi / trả " + RETURN_DAYS + " ngày kể từ ngày mua";
        }
        if (alreadyReturned(invoice).compareTo(invoice.getGrandTotal()) >= 0) {
            return "Khách đã trả hết hàng của hoá đơn này";
        }
        return null;
    }

    private LocalDateTime completedAt(Invoice invoice) {
        return invoice.getCompletedAt() != null ? invoice.getCompletedAt() : invoice.getCreatedAt();
    }

    private LocalDateTime deadline(Invoice invoice) {
        return completedAt(invoice).plusDays(RETURN_DAYS);
    }

    /** Part of the price the customer really paid: grand total / goods subtotal (1 without discount). */
    private static BigDecimal discountFactor(Invoice invoice) {
        BigDecimal subtotal = invoice.getSubtotalAmount();
        if (subtotal == null || subtotal.signum() <= 0) {
            return BigDecimal.ONE;
        }
        return invoice.getGrandTotal().divide(subtotal, 10, RoundingMode.HALF_UP).min(BigDecimal.ONE);
    }

    static BigDecimal unitValue(InvoiceDetail detail, BigDecimal factor) {
        return detail.getUnitPrice().multiply(factor);
    }

    public Map<Long, Integer> returnedQuantities(Invoice invoice) {
        Map<Long, Integer> returned = new HashMap<>();
        for (Object[] row : returnRepository.returnedQuantities(invoice.getInvoiceId().intValue())) {
            returned.put(((Number) row[0]).longValue(), ((Number) row[1]).intValue());
        }
        return returned;
    }

    private BigDecimal alreadyReturned(Invoice invoice) {
        return returnRepository.findByInvoiceIdOrderByReturnIdAsc(invoice.getInvoiceId().intValue()).stream()
                .map(PosReturn::getReturnedValue).reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    ReturnView returnView(PosReturn item, Invoice invoice, Map<Integer, String> staffNames) {
        Map<Long, InvoiceDetail> details = new HashMap<>();
        invoice.getDetails().forEach(detail -> details.put(detail.getInvoiceDetailId(), detail));
        String exchangeCode = item.getExchangeInvoiceId() == null ? null
                : invoiceRepository.findById(item.getExchangeInvoiceId().longValue()).map(Invoice::getInvoiceCode).orElse(null);
        return new ReturnView(item.getReturnId(), item.getReturnCode(), item.getCreatedAt(),
                staffNames.getOrDefault(item.getStaffId(), "Nhân viên #" + item.getStaffId()), item.getReturnedValue(),
                item.getRefundAmount(), item.getRefundMethod(), exchangeCode, item.getReason(),
                item.getLines().stream().map(line -> {
                    InvoiceDetail detail = details.get(line.getInvoiceDetailId());
                    return new ReturnLineView(detail == null ? null : detail.getSkuSnapshot(),
                            detail == null ? null : detail.getProductNameSnapshot(),
                            detail == null ? null : detail.getOptionSnapshot(), line.getQuantity(), line.getReturnedValue());
                }).toList());
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
    }
}
