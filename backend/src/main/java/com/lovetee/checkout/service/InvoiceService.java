package com.lovetee.checkout.service;

import com.lovetee.myaccount.service.MyProfileService;
import com.lovetee.product.service.VariantImages;
import com.lovetee.account.service.AccountDirectory;
import com.lovetee.cart.entity.CartItem;
import com.lovetee.cart.repository.CartItemRepository;
import com.lovetee.cart.service.CartLinePricing;
import com.lovetee.cart.service.CartService;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.checkout.dto.*;
import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.entity.InvoiceDetail;
import com.lovetee.checkout.entity.InvoiceHistory;
import com.lovetee.checkout.entity.InvoiceStatus;
import com.lovetee.mail.OrderThankYouMail;
import com.lovetee.checkout.entity.PaymentTransaction;
import com.lovetee.checkout.repository.InvoiceHistoryRepository;
import com.lovetee.checkout.repository.InvoiceRepository;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.inventory.service.InventoryService;
import com.lovetee.myaccount.service.MyAddressService;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.voucher.service.AppliedVoucher;
import com.lovetee.voucher.service.VoucherService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class InvoiceService {

    private final InvoiceRepository invoiceRepository;
    private final InvoiceHistoryRepository invoiceHistoryRepository;
    private final CartItemRepository cartItemRepository;
    private final CartService cartService;
    private final CheckoutService checkoutService;
    private final VoucherService voucherService;
    private final InvoiceCodeGenerator invoiceCodeGenerator;
    private final ShippingFeePolicy shippingFeePolicy;
    private final InvoiceStatusService invoiceStatusService;
    private final AccountDirectory accountDirectory;
    private final InventoryService inventoryService;
    private final MyAddressService myAddressService;
    private final InvoiceWalletPayments walletPayments;
    private final CartLinePricing linePricing;
    private final InvoiceTransferService invoiceTransferService;
    private final InvoiceRefundService invoiceRefundService;
    private final OrderThankYouMail thankYouMail;
    private final MyProfileService myProfileService;

    /**
     * Online orders accept cash on delivery or bank transfer, with or without a part from Ví LoveTee, or the wallet
     * alone (CK_payment_transactions_method).
     */
    private static final Set<String> ONLINE_PAYMENT_METHODS = Set.of("cod", "bank_transfer", InvoiceWalletPayments.WALLET);

    /** Cart checkout (POST /invoices). */
    public CreateInvoiceResponse createInvoice(Long customerId, CreateInvoiceRequest request) {
        if (request.getAddressId() != null) {
            // delivered to an address of the customer's book: its snapshot is written on the invoice
            MyAddressService.Receiver receiver = myAddressService.receiverOf(customerId, request.getAddressId());
            request.setRecipientName(receiver.name());
            request.setReceiverPhone(receiver.phone());
            request.setReceiverFullAddress(receiver.fullAddress());
        }
        validateDeliveryInfo(request.getRecipientName(), request.getReceiverPhone(),
                request.getReceiverFullAddress(), request.getPaymentMethod());
        // only the ticked lines (request.cartItemIds; null = the whole cart) are ordered and leave the cart
        List<CartItem> cartItems = cartService.selectItems(customerId, request.getCartItemIds());
        if (cartItems.isEmpty()) {
            throw new BadRequestException("Giỏ hàng của bạn đang trống, không thể tạo đơn hàng");
        }

        BigDecimal subtotal = BigDecimal.ZERO;
        List<InvoiceDetail> details = new ArrayList<>();
        // single shirts at their price now (sale applied), pairs at the pair price split between their two lines
        Map<Long, CartLinePricing.LinePrice> prices = linePricing.pricesOf(cartItems);

        for (CartItem item : cartItems) {
            ProductVariant variant = item.getVariant();
            if (!CartService.isSellable(variant)) {
                throw new ConflictException("Sản phẩm \"" + (variant != null && variant.getProduct() != null ? variant.getProduct().getProductName() : "trong giỏ")
                        + "\"" + (variant != null ? " (" + variant.getSize() + " / " + variant.getColor() + ")" : "") + " đã ngừng bán, vui lòng xoá khỏi giỏ hàng");
            }
            if (!CartService.isLineSellable(item)) {
                throw new ConflictException("\"" + variant.getProduct().getProductName() + "\": " + CartService.PAIR_NOT_SOLD
                        + ", vui lòng xoá cặp khỏi giỏ hàng");
            }
            CartLinePricing.LinePrice price = prices.get(item.getCartItemId());
            BigDecimal unitPrice = price.unitPrice();
            String productName = variant.getProduct().getProductName();
            String sku = variant.getSku();
            String option = (item.getPairGroupId() != null ? "Áo cặp | " : "") + "Size: " + variant.getSize() + " | Màu: " + variant.getColor();

            BigDecimal lineTotal = unitPrice.multiply(BigDecimal.valueOf(item.getQuantity()));
            subtotal = subtotal.add(lineTotal);

            details.add(InvoiceDetail.builder()
                    .variant(variant)
                    .productNameSnapshot(productName)
                    .skuSnapshot(sku)
                    .optionSnapshot(option)
                    .quantity(item.getQuantity())
                    .unitPrice(unitPrice)
                    .originalUnitPrice(price.discounted() ? price.originalUnitPrice() : null)
                    .pairGroupId(item.getPairGroupId())
                    .lineTotal(lineTotal)
                    .build());
        }

        // same fee as the checkout preview: measured distance from the shop (or province zone), weight of the lines
        ShippingFeePolicy.ShippingQuote shipping = checkoutService.shippingQuote(customerId, request.getAddressId(),
                request.getReceiverFullAddress(), cartItems, subtotal);
        InvoiceTotals totals = calculateTotals(customerId, subtotal, BigDecimal.ZERO, shipping.fee(), request.getVoucherCodes(), true);

        Invoice invoice = Invoice.builder()
                .invoiceCode(invoiceCodeGenerator.nextCode())
                .invoiceChannel("online")
                .customerId(customerId)
                .receiverName(request.getRecipientName().trim())
                .receiverPhone(request.getReceiverPhone().trim())
                .receiverFullAddress(request.getReceiverFullAddress().trim())
                .subtotalAmount(totals.subtotalAmount())
                .customizationFee(totals.customizationFee())
                .discountAmount(totals.discountAmount())
                .shippingFee(totals.shippingFee())
                .shippingDistanceM(shipping.distanceMeters())
                .shippingDurationS(shipping.durationSeconds())
                .shippingSource(shipping.source())
                .grandTotal(totals.grandTotal())
                .invoiceStatus(InvoiceStatus.PENDING.getCode())
                .paymentStatus("unpaid")
                .shippingStatus("pending")
                .note(request.getNote())
                .build();
        details.forEach(invoice::addDetail);
        // gift vouchers: their gift at 0 ₫, part of the stock check below
        voucherService.giftLines(appliedOf(totals)).forEach(invoice::addDetail);
        walletPayments.addPayments(invoice, customerId, request.getWalletAmount(), request.getPaymentMethod());

        // Locks the stock rows, then every line must fit in what can still be sold (409 otherwise); the lock is held
        // until the order is committed, so two customers cannot both take the last unit.
        inventoryService.lockAvailable(InvoiceStockService.quantitiesByVariant(invoice));
        Invoice saved = invoiceRepository.save(invoice);
        walletPayments.chargeWallet(saved, null); // same transaction: no order without its wallet debit, and back
        recordVoucherUsage(customerId, saved, totals);
        invoiceStatusService.recordCreation(saved, null, "Tạo từ giỏ hàng");
        if (!InvoiceWalletPayments.waitsForTransfer(saved)) {
            // COD / wallet: the order is placed; a bank transfer gets its card when the money arrives
            thankYouMail.sendAfterCommit(saved.getInvoiceId());
        }

        // The ordered lines leave the cart; the lines that were not ticked stay in it
        cartItemRepository.deleteAll(cartItems);
        // an account signed up with Google has no phone yet: the receiver phone just typed becomes its phone
        myProfileService.fillPhoneIfMissing(customerId, saved.getReceiverPhone());

        return toCreateResponse(saved);
    }

    /**
     * Money of an online invoice. Shipping and voucher conditions use the goods subtotal (same rule as the cart
     * checkout); vouchers are validated by the voucher module with the customer's own couple.
     * strict = invalid voucher codes throw instead of being skipped.
     */
    @Transactional(readOnly = true)
    public InvoiceTotals calculateTotals(Long customerId, BigDecimal subtotal, BigDecimal customizationFee,
                                        List<String> voucherCodes, boolean strict) {
        return calculateTotals(customerId, subtotal, customizationFee, shippingFeePolicy.quote(subtotal, null, 0).fee(), voucherCodes, strict);
    }

    /** Same, with the shipping fee already computed (zone and weight known). */
    @Transactional(readOnly = true)
    public InvoiceTotals calculateTotals(Long customerId, BigDecimal subtotal, BigDecimal customizationFee,
                                        BigDecimal shippingFee, List<String> voucherCodes, boolean strict) {
        BigDecimal customization = customizationFee == null ? BigDecimal.ZERO : customizationFee;
        List<AppliedVoucherResponse> appliedVouchers = checkoutService.applyVouchers(
                customerId, voucherCodes, subtotal, shippingFee, strict);
        BigDecimal discountAmount = appliedVouchers.stream()
                .map(AppliedVoucherResponse::getDiscountAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal grandTotal = subtotal.add(customization).add(shippingFee).subtract(discountAmount);
        if (grandTotal.compareTo(BigDecimal.ZERO) < 0) {
            grandTotal = BigDecimal.ZERO;
        }
        return new InvoiceTotals(subtotal, customization, discountAmount, shippingFee, grandTotal, appliedVouchers);
    }

    /**
     * The voucher module locks and re-checks every applied voucher, marks it used (or records the single use of a
     * public code), increases used_count and writes invoice_vouchers.
     */
    private void recordVoucherUsage(Long customerId, Invoice invoice, InvoiceTotals totals) {
        voucherService.consume(customerId.intValue(), invoice.getInvoiceId().intValue(), totals.subtotalAmount(),
                totals.shippingFee(), appliedOf(totals));
    }

    private static List<AppliedVoucher> appliedOf(InvoiceTotals totals) {
        return totals.appliedVouchers().stream()
                .map(applied -> new AppliedVoucher(applied.getVoucherId(), applied.getCustomerVoucherId(),
                        applied.getCode(), applied.getDiscountType(), applied.getDiscountAmount(), applied.getLabel(),
                        applied.getGiftVariantId(), applied.getGiftQuantity()))
                .toList();
    }

    private void validateDeliveryInfo(String receiverName, String receiverPhone, String receiverFullAddress,
                                      String paymentMethod) {
        if (isBlank(receiverName) || isBlank(receiverPhone) || isBlank(receiverFullAddress)) {
            throw new BadRequestException("Vui lòng nhập đầy đủ họ tên, số điện thoại và địa chỉ người nhận");
        }
        if (!receiverPhone.trim().matches("^0\\d{9}$")) {
            throw new BadRequestException("Số điện thoại người nhận phải gồm 10 chữ số và bắt đầu bằng 0");
        }
        if (paymentMethod != null && !ONLINE_PAYMENT_METHODS.contains(paymentMethod)) {
            throw new BadRequestException("Phương thức thanh toán không hợp lệ");
        }
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private static String truncate(String value, int maxLength) {
        return value == null || value.length() <= maxLength ? value : value.substring(0, maxLength);
    }

    @Transactional(readOnly = true)
    public List<InvoiceDetailResponse> getMyInvoices(Long customerId) {
        return invoiceRepository.findByCustomerIdOrderByCreatedAtDesc(customerId)
                .stream()
                .map(this::toDetailResponse)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public InvoiceDetailResponse getMyInvoice(Long customerId, Long invoiceId) {
        Invoice invoice = invoiceRepository.findByInvoiceIdAndCustomerId(invoiceId, customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn hàng #" + invoiceId));
        return toDetailResponse(invoice);
    }

    /** Customer cancellation goes through the shared status service (stock, history, notification). */
    public InvoiceDetailResponse cancelMyInvoice(Long customerId, Integer accountId, Long invoiceId, CancelInvoiceRequest request) {
        Invoice invoice = invoiceStatusService.cancelByCustomer(customerId, invoiceId,
                request != null ? request.getReason() : null,
                request == null ? null : new InvoiceWalletPayments.RefundInstruction(request.getRefundMethod(),
                        request.getRefundBankAccountId(), null), accountId);
        return toDetailResponse(invoice);
    }

    public CreateInvoiceResponse toCreateResponse(Invoice invoice) {
        return CreateInvoiceResponse.builder()
                .invoiceId(invoice.getInvoiceId())
                .invoiceCode(invoice.getInvoiceCode())
                .invoiceStatus(invoice.getInvoiceStatus())
                .paymentStatus(invoice.getPaymentStatus())
                .grandTotal(invoice.getGrandTotal())
                .build();
    }

    public InvoiceDetailResponse toDetailResponse(Invoice inv) {
        List<InvoiceItemResponse> itemResponses = new ArrayList<>();
        if (inv.getDetails() != null) {
            for (InvoiceDetail d : inv.getDetails()) {
                itemResponses.add(InvoiceItemResponse.builder()
                        .invoiceDetailId(d.getInvoiceDetailId())
                        .productName(d.getProductNameSnapshot())
                        .sku(d.getSkuSnapshot())
                        .option(d.getOptionSnapshot())
                        .quantity(d.getQuantity())
                        .unitPrice(d.getUnitPrice())
                        .originalUnitPrice(d.getOriginalUnitPrice())
                        .lineTotal(d.getLineTotal())
                        .pairGroupId(d.getPairGroupId())
                        .customRequestId(d.getCustomRequestId())
                        .customRequestItemId(d.getCustomRequestItemId())
                        .gift(d.gift())
                        .imageUrl(VariantImages.imageOf(d.getVariant()))
                        .build());
            }
        }

        // the method of the part not paid from the wallet ("wallet" when the wallet paid everything)
        String method = "cod";
        BigDecimal walletAmount = BigDecimal.ZERO;
        if (inv.getTransactions() != null && !inv.getTransactions().isEmpty()) {
            method = inv.getTransactions().stream().map(PaymentTransaction::getPaymentMethod)
                    .filter(m -> !InvoiceWalletPayments.WALLET.equals(m)).findFirst().orElse(InvoiceWalletPayments.WALLET);
            walletAmount = inv.getTransactions().stream()
                    .filter(tx -> InvoiceWalletPayments.WALLET.equals(tx.getPaymentMethod()))
                    .map(PaymentTransaction::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        }

        return InvoiceDetailResponse.builder()
                .invoiceId(inv.getInvoiceId())
                .invoiceCode(inv.getInvoiceCode())
                .invoiceChannel(inv.getInvoiceChannel())
                .invoiceStatus(inv.getInvoiceStatus())
                .paymentStatus(inv.getPaymentStatus())
                .shippingStatus(inv.getShippingStatus())
                .buyerName(inv.getBuyerName())
                .buyerPhone(inv.getBuyerPhone())
                .receiverName(inv.getReceiverName())
                .receiverPhone(inv.getReceiverPhone())
                .receiverFullAddress(inv.getReceiverFullAddress())
                .subtotalAmount(inv.getSubtotalAmount())
                .customizationFee(inv.getCustomizationFee())
                .discountAmount(inv.getDiscountAmount())
                .shippingFee(inv.getShippingFee())
                .shippingDistanceM(inv.getShippingDistanceM())
                .shippingDurationS(inv.getShippingDurationS())
                .shippingSource(inv.getShippingSource())
                .grandTotal(inv.getGrandTotal())
                .paymentMethod(method)
                .walletAmount(walletAmount)
                .carrierName(inv.getCarrierName())
                .trackingCode(inv.getTrackingCode())
                .note(inv.getNote())
                .awaitingTransfer(InvoiceWalletPayments.waitsForTransfer(inv))
                .paymentExpiresAt(inv.getPaymentExpiresAt())
                .transfer(invoiceTransferService.instructionFor(inv))
                .createdAt(inv.getCreatedAt())
                .updatedAt(inv.getUpdatedAt())
                .items(itemResponses)
                .histories(histories(inv.getInvoiceId()))
                .refunds(invoiceRefundService.ofInvoice(inv.getInvoiceId()))
                .paidOutsideWallet(inv.getTransactions() == null ? BigDecimal.ZERO : inv.getTransactions().stream()
                        .filter(tx -> "success".equals(tx.getStatus()) && !"wallet".equals(tx.getPaymentMethod()))
                        .map(tx -> tx.getAmount()).reduce(BigDecimal.ZERO, BigDecimal::add))
                .build();
    }

    /** Status timeline with the name of the account behind each change. */
    private List<InvoiceHistoryResponse> histories(Long invoiceId) {
        List<InvoiceHistory> rows = invoiceHistoryRepository.findByInvoiceIdOrderByCreatedAtAscHistoryIdAsc(invoiceId);
        Map<Integer, String> names = accountDirectory.displayNames(rows.stream().map(InvoiceHistory::getUpdatedByAccountId).toList());
        return rows.stream().map(history -> {
            InvoiceHistoryResponse response = toHistoryResponse(history);
            response.setUpdatedByName(history.getUpdatedByAccountId() == null ? null : names.get(history.getUpdatedByAccountId()));
            return response;
        }).toList();
    }

    public static InvoiceHistoryResponse toHistoryResponse(InvoiceHistory history) {
        return InvoiceHistoryResponse.builder()
                .historyId(history.getHistoryId())
                .statusFrom(history.getStatusFrom())
                .statusTo(history.getStatusTo())
                .statusToLabel(InvoiceStatus.fromCode(history.getStatusTo()).map(InvoiceStatus::getLabel)
                        .orElse(history.getStatusTo()))
                .note(history.getNote())
                .updatedByAccountId(history.getUpdatedByAccountId())
                .createdAt(history.getCreatedAt())
                .build();
    }
}
