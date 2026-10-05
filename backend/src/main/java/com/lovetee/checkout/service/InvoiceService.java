package com.lovetee.checkout.service;

import com.lovetee.cart.entity.CartItem;
import com.lovetee.cart.repository.CartItemRepository;
import com.lovetee.checkout.dto.*;
import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.entity.InvoiceDetail;
import com.lovetee.checkout.entity.PaymentTransaction;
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
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Transactional
public class InvoiceService {

    private final InvoiceRepository invoiceRepository;
    private final CartItemRepository cartItemRepository;
    private final CheckoutService checkoutService;
    private final VoucherRepository voucherRepository;
    private final CustomerVoucherRepository customerVoucherRepository;
    private final InvoiceVoucherRepository invoiceVoucherRepository;

    /** Online orders accept cash on delivery or bank transfer (CK_payment_transactions_method). */
    private static final Set<String> ONLINE_PAYMENT_METHODS = Set.of("cod", "bank_transfer");

    public CreateInvoiceResponse createInvoice(Long customerId, CreateInvoiceRequest request) {
        validateDeliveryInfo(request);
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

            InvoiceDetail detail = InvoiceDetail.builder()
                    .variant(variant)
                    .bundle(bundle)
                    .productNameSnapshot(productName)
                    .skuSnapshot(sku)
                    .optionSnapshot(option)
                    .quantity(item.getQuantity())
                    .unitPrice(unitPrice)
                    .lineTotal(lineTotal)
                    .build();

            details.add(detail);
        }

        // Shipping fee (Free if subtotal >= 499,000 VND)
        BigDecimal shippingFee = subtotal.compareTo(new BigDecimal("499000")) >= 0
                ? BigDecimal.ZERO
                : new BigDecimal("30000");

        // Voucher discounts (validated through VoucherService, strict mode)
        List<AppliedVoucherResponse> appliedVouchers = checkoutService.applyVouchers(
                customerId,
                request != null ? request.getVoucherCodes() : null,
                request != null ? request.getCoupleId() : null,
                subtotal, shippingFee, true);
        BigDecimal discountAmount = appliedVouchers.stream()
                .map(AppliedVoucherResponse::getDiscountAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal grandTotal = subtotal.add(shippingFee).subtract(discountAmount);
        if (grandTotal.compareTo(BigDecimal.ZERO) < 0) {
            grandTotal = BigDecimal.ZERO;
        }

        // Generate unique code: INV20261005XXXX
        String datePrefix = DateTimeFormatter.ofPattern("yyyyMMdd").format(LocalDate.now());
        long randomSuffix = (System.currentTimeMillis() % 9000L) + 1000L;
        String invoiceCode = "INV" + datePrefix + randomSuffix;

        Invoice invoice = Invoice.builder()
                .invoiceCode(invoiceCode)
                .invoiceChannel("online")
                .customerId(customerId)
                .receiverName(request.getRecipientName().trim())
                .receiverPhone(request.getReceiverPhone().trim())
                .receiverFullAddress(request.getReceiverFullAddress().trim())
                .subtotalAmount(subtotal)
                .customizationFee(BigDecimal.ZERO)
                .discountAmount(discountAmount)
                .shippingFee(shippingFee)
                .grandTotal(grandTotal)
                .invoiceStatus("pending")
                .paymentStatus("unpaid")
                .shippingStatus("pending")
                .note(request != null ? request.getNote() : null)
                .build();

        for (InvoiceDetail d : details) {
            invoice.addDetail(d);
        }

        String paymentMethod = request.getPaymentMethod() != null ? request.getPaymentMethod() : "cod";
        PaymentTransaction transaction = PaymentTransaction.builder()
                .paymentMethod(paymentMethod)
                .amount(grandTotal)
                .status("pending")
                .build();
        invoice.addTransaction(transaction);

        Invoice saved = invoiceRepository.save(invoice);

        // Consume vouchers and link them to the invoice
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
            iv.setInvoiceId(saved.getInvoiceId().intValue());
            iv.setVoucher(voucher);
            iv.setCustomerVoucher(cv);
            iv.setDiscountAmount(av.getDiscountAmount());
            invoiceVoucherRepository.save(iv);
        }

        // Clear user's cart after creating invoice
        cartItemRepository.deleteByCustomerId(customerId);

        return CreateInvoiceResponse.builder()
                .invoiceId(saved.getInvoiceId())
                .invoiceCode(saved.getInvoiceCode())
                .invoiceStatus(saved.getInvoiceStatus())
                .paymentStatus(saved.getPaymentStatus())
                .grandTotal(saved.getGrandTotal())
                .build();
    }

    private void validateDeliveryInfo(CreateInvoiceRequest request) {
        if (request == null || isBlank(request.getRecipientName()) || isBlank(request.getReceiverPhone())
                || isBlank(request.getReceiverFullAddress())) {
            throw new BadRequestException("Vui lòng nhập đầy đủ họ tên, số điện thoại và địa chỉ người nhận");
        }
        if (!request.getReceiverPhone().trim().matches("^0\\d{9}$")) {
            throw new BadRequestException("Số điện thoại người nhận phải gồm 10 chữ số và bắt đầu bằng 0");
        }
        if (request.getPaymentMethod() != null && !ONLINE_PAYMENT_METHODS.contains(request.getPaymentMethod())) {
            throw new BadRequestException("Phương thức thanh toán không hợp lệ");
        }
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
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

    public InvoiceDetailResponse cancelMyInvoice(Long customerId, Long invoiceId, CancelInvoiceRequest request) {
        Invoice invoice = invoiceRepository.findByInvoiceIdAndCustomerId(invoiceId, customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn hàng #" + invoiceId));

        if (!"pending".equalsIgnoreCase(invoice.getInvoiceStatus()) && !"confirmed".equalsIgnoreCase(invoice.getInvoiceStatus())) {
            throw new BadRequestException("Đơn hàng đang ở trạng thái '" + invoice.getInvoiceStatus() + "', không thể hủy");
        }

        invoice.setInvoiceStatus("cancelled");
        if (request != null && request.getReason() != null && !request.getReason().trim().isEmpty()) {
            String currentNote = invoice.getNote() != null ? invoice.getNote() + " | " : "";
            invoice.setNote(currentNote + "Lý do hủy: " + request.getReason().trim());
        }

        return toDetailResponse(invoiceRepository.save(invoice));
    }

    private InvoiceDetailResponse toDetailResponse(Invoice inv) {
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
                .items(itemResponses)
                .build();
    }
}
