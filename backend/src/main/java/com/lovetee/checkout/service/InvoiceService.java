package com.lovetee.checkout.service;

import com.lovetee.cart.entity.CartItem;
import com.lovetee.cart.repository.CartItemRepository;
import com.lovetee.checkout.dto.*;
import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.entity.InvoiceDetail;
import com.lovetee.checkout.entity.InvoiceHistory;
import com.lovetee.checkout.entity.InvoiceStatus;
import com.lovetee.checkout.entity.PaymentTransaction;
import com.lovetee.checkout.repository.InvoiceHistoryRepository;
import com.lovetee.checkout.repository.InvoiceRepository;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.product.entity.ProductBundle;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.voucher.entity.CustomerVoucher;
import com.lovetee.voucher.entity.InvoiceVoucher;
import com.lovetee.voucher.entity.Voucher;
import com.lovetee.voucher.repository.CustomerVoucherRepository;
import com.lovetee.voucher.repository.InvoiceVoucherRepository;
import com.lovetee.voucher.repository.VoucherRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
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
    private final CheckoutService checkoutService;
    private final VoucherRepository voucherRepository;
    private final CustomerVoucherRepository customerVoucherRepository;
    private final InvoiceVoucherRepository invoiceVoucherRepository;
    private final InvoiceCodeGenerator invoiceCodeGenerator;
    private final ShippingFeePolicy shippingFeePolicy;
    private final InvoiceStatusService invoiceStatusService;

    /** Online orders accept cash on delivery or bank transfer (CK_payment_transactions_method). */
    private static final Set<String> ONLINE_PAYMENT_METHODS = Set.of("cod", "bank_transfer");

    /** Cart checkout (POST /invoices). */
    public CreateInvoiceResponse createInvoice(Long customerId, CreateInvoiceRequest request) {
        validateDeliveryInfo(request.getRecipientName(), request.getReceiverPhone(),
                request.getReceiverFullAddress(), request.getPaymentMethod());
        List<CartItem> cartItems = cartItemRepository.findByCustomerIdOrderByUpdatedAtDesc(customerId);
        if (cartItems == null || cartItems.isEmpty()) {
            throw new BadRequestException("Giỏ hàng của bạn đang trống, không thể tạo đơn hàng");
        }

        BigDecimal subtotal = BigDecimal.ZERO;
        List<InvoiceDetail> details = new ArrayList<>();

        for (CartItem item : cartItems) {
            BigDecimal unitPrice = BigDecimal.ZERO;
            String productName = "Sản phẩm";
            String sku = "";
            String option = "";
            ProductVariant variant = item.getVariant();
            ProductBundle bundle = item.getBundle();

            if (variant != null) {
                unitPrice = variant.getEffectivePrice();
                productName = variant.getProduct() != null ? variant.getProduct().getProductName() : "Áo thun LoveTee";
                sku = variant.getSku();
                option = "Size: " + variant.getSize() + " | Màu: " + variant.getColor();
            } else if (bundle != null) {
                unitPrice = bundle.getBundlePrice();
                productName = bundle.getBundleName();
                sku = "BUNDLE-" + bundle.getBundleId();
                option = "Set đồ đôi";
            }

            BigDecimal lineTotal = unitPrice.multiply(BigDecimal.valueOf(item.getQuantity()));
            subtotal = subtotal.add(lineTotal);

            details.add(InvoiceDetail.builder()
                    .variant(variant)
                    .bundle(bundle)
                    .productNameSnapshot(productName)
                    .skuSnapshot(sku)
                    .optionSnapshot(option)
                    .quantity(item.getQuantity())
                    .unitPrice(unitPrice)
                    .lineTotal(lineTotal)
                    .build());
        }

        InvoiceTotals totals = calculateTotals(customerId, request.getCoupleId(), subtotal, BigDecimal.ZERO,
                request.getVoucherCodes(), true);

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
                .grandTotal(totals.grandTotal())
                .invoiceStatus(InvoiceStatus.PENDING.getCode())
                .paymentStatus("unpaid")
                .shippingStatus("pending")
                .note(request.getNote())
                .build();
        details.forEach(invoice::addDetail);
        invoice.addTransaction(PaymentTransaction.builder()
                .paymentMethod(request.getPaymentMethod() != null ? request.getPaymentMethod() : "cod")
                .amount(totals.grandTotal())
                .status("pending")
                .build());

        Invoice saved = invoiceRepository.save(invoice);
        recordVoucherUsage(saved, totals.appliedVouchers());
        invoiceStatusService.recordCreation(saved, null, "Tạo từ giỏ hàng");

        // Clear user's cart after creating invoice
        cartItemRepository.deleteByCustomerId(customerId);

        return toCreateResponse(saved);
    }

    /**
     * Invoice of an approved custom request (no cart). The custom module validates the request, the variants
     * and the stock, and links the request to the returned invoice; this method prices and saves the invoice
     * with the same rules as the cart checkout (code, shipping, vouchers, payment, history).
     */
    public Invoice createInvoiceFromCustomRequest(CustomRequestInvoiceDraft draft) {
        validateDeliveryInfo(draft.receiverName(), draft.receiverPhone(), draft.receiverFullAddress(), draft.paymentMethod());
        if (draft.lines() == null || draft.lines().isEmpty()) {
            throw new BadRequestException("Yêu cầu custom không có áo nào để đặt hàng");
        }

        BigDecimal subtotal = draft.lines().stream()
                .map(CustomRequestInvoiceDraft.Line::unitPrice)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        InvoiceTotals totals = calculateTotals(draft.customerId(), draft.coupleId(), subtotal,
                draft.customizationFee(), draft.voucherCodes(), true);

        Invoice invoice = Invoice.builder()
                .invoiceCode(invoiceCodeGenerator.nextCode())
                .invoiceChannel("online")
                .customerId(draft.customerId())
                .coupleId(draft.coupleId())
                .receiverName(draft.receiverName().trim())
                .receiverPhone(draft.receiverPhone().trim())
                .receiverFullAddress(draft.receiverFullAddress().trim())
                .subtotalAmount(totals.subtotalAmount())
                .customizationFee(totals.customizationFee())
                .discountAmount(totals.discountAmount())
                .shippingFee(totals.shippingFee())
                .grandTotal(totals.grandTotal())
                .invoiceStatus(InvoiceStatus.PENDING.getCode())
                .paymentStatus("unpaid")
                .shippingStatus("pending")
                .note(draft.note())
                .build();
        for (CustomRequestInvoiceDraft.Line line : draft.lines()) {
            invoice.addDetail(InvoiceDetail.builder()
                    .variant(line.variant())
                    .customRequestId(line.customRequestId())
                    .customRequestItemId(line.customRequestItemId())
                    .productNameSnapshot(line.productNameSnapshot())
                    .skuSnapshot(line.variant().getSku())
                    .optionSnapshot(truncate(line.optionSnapshot(), 255))
                    .quantity(1)
                    .unitPrice(line.unitPrice())
                    .lineTotal(line.unitPrice())
                    .build());
        }
        invoice.addTransaction(PaymentTransaction.builder()
                .paymentMethod(draft.paymentMethod() != null ? draft.paymentMethod() : "cod")
                .amount(totals.grandTotal())
                .status("pending")
                .build());

        Invoice saved = invoiceRepository.save(invoice);
        recordVoucherUsage(saved, totals.appliedVouchers());
        invoiceStatusService.recordCreation(saved, draft.actorAccountId(), draft.historyNote());
        log.info("Invoice {} created from a custom request for customer {}", saved.getInvoiceCode(), draft.customerId());
        return saved;
    }

    /**
     * Money of an online invoice. Shipping uses the goods subtotal (same rule as the cart checkout);
     * vouchers are validated by the voucher module. strict = invalid voucher codes throw instead of being skipped.
     */
    @Transactional(readOnly = true)
    public InvoiceTotals calculateTotals(Long customerId, Integer coupleId, BigDecimal subtotal,
                                        BigDecimal customizationFee, List<String> voucherCodes, boolean strict) {
        BigDecimal customization = customizationFee == null ? BigDecimal.ZERO : customizationFee;
        BigDecimal shippingFee = shippingFeePolicy.calculate(subtotal);
        List<AppliedVoucherResponse> appliedVouchers = checkoutService.applyVouchers(
                customerId, voucherCodes, coupleId, subtotal, shippingFee, strict);
        BigDecimal discountAmount = appliedVouchers.stream()
                .map(AppliedVoucherResponse::getDiscountAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal grandTotal = subtotal.add(customization).add(shippingFee).subtract(discountAmount);
        if (grandTotal.compareTo(BigDecimal.ZERO) < 0) {
            grandTotal = BigDecimal.ZERO;
        }
        return new InvoiceTotals(subtotal, customization, discountAmount, shippingFee, grandTotal, appliedVouchers);
    }

    /** Marks the applied customer vouchers as used and links them to the invoice (invoice_vouchers). */
    private void recordVoucherUsage(Invoice invoice, List<AppliedVoucherResponse> appliedVouchers) {
        for (AppliedVoucherResponse av : appliedVouchers) {
            Voucher voucher = voucherRepository.findById(av.getVoucherId())
                    .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy voucher " + av.getCode()));
            CustomerVoucher cv = customerVoucherRepository.findById(av.getCustomerVoucherId())
                    .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy voucher của khách hàng " + av.getCode()));

            cv.setStatus("used");
            cv.setUsedAt(LocalDateTime.now());
            customerVoucherRepository.save(cv);

            voucher.setUsedCount(voucher.getUsedCount() + 1);
            voucherRepository.save(voucher);

            InvoiceVoucher iv = new InvoiceVoucher();
            iv.setInvoiceId(invoice.getInvoiceId().intValue());
            iv.setVoucher(voucher);
            iv.setCustomerVoucher(cv);
            iv.setDiscountAmount(av.getDiscountAmount());
            invoiceVoucherRepository.save(iv);
        }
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
                request != null ? request.getReason() : null, accountId);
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
                        .lineTotal(d.getLineTotal())
                        .customRequestId(d.getCustomRequestId())
                        .customRequestItemId(d.getCustomRequestItemId())
                        .build());
            }
        }

        String method = "cod";
        if (inv.getTransactions() != null && !inv.getTransactions().isEmpty()) {
            method = inv.getTransactions().get(0).getPaymentMethod();
        }

        return InvoiceDetailResponse.builder()
                .invoiceId(inv.getInvoiceId())
                .invoiceCode(inv.getInvoiceCode())
                .invoiceChannel(inv.getInvoiceChannel())
                .invoiceStatus(inv.getInvoiceStatus())
                .paymentStatus(inv.getPaymentStatus())
                .shippingStatus(inv.getShippingStatus())
                .receiverName(inv.getReceiverName())
                .receiverPhone(inv.getReceiverPhone())
                .receiverFullAddress(inv.getReceiverFullAddress())
                .subtotalAmount(inv.getSubtotalAmount())
                .customizationFee(inv.getCustomizationFee())
                .discountAmount(inv.getDiscountAmount())
                .shippingFee(inv.getShippingFee())
                .grandTotal(inv.getGrandTotal())
                .paymentMethod(method)
                .note(inv.getNote())
                .createdAt(inv.getCreatedAt())
                .updatedAt(inv.getUpdatedAt())
                .items(itemResponses)
                .histories(invoiceHistoryRepository.findByInvoiceIdOrderByCreatedAtAscHistoryIdAsc(inv.getInvoiceId())
                        .stream().map(InvoiceService::toHistoryResponse).toList())
                .build();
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
