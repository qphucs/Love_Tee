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
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Transactional
public class InvoiceService {

    private final InvoiceRepository invoiceRepository;
    private final CartItemRepository cartItemRepository;

    public CreateInvoiceResponse createInvoice(Long customerId, CreateInvoiceRequest request) {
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

        // Voucher discounts
        BigDecimal discountAmount = BigDecimal.ZERO;
        if (request != null && request.getVoucherCodes() != null) {
            for (String code : request.getVoucherCodes()) {
                if (code == null || code.trim().isEmpty()) continue;
                String normalized = code.trim().toUpperCase();
                BigDecimal voucherDiscount;
                if ("COUPLE10".equals(normalized)) {
                    voucherDiscount = subtotal.multiply(new BigDecimal("0.10")).setScale(0, RoundingMode.HALF_UP);
                } else if ("LOVE50K".equals(normalized)) {
                    voucherDiscount = new BigDecimal("50000");
                } else {
                    voucherDiscount = subtotal.multiply(new BigDecimal("0.05")).setScale(0, RoundingMode.HALF_UP);
                }
                if (voucherDiscount.compareTo(subtotal) > 0) voucherDiscount = subtotal;
                discountAmount = discountAmount.add(voucherDiscount);
            }
        }

        // Shipping fee (Free if subtotal >= 499,000 VND)
        BigDecimal shippingFee = subtotal.compareTo(new BigDecimal("499000")) >= 0
                ? BigDecimal.ZERO
                : new BigDecimal("30000");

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
                .receiverName(request != null && request.getRecipientName() != null ? request.getRecipientName() : "Khách hàng")
                .receiverPhone(request != null && request.getReceiverPhone() != null ? request.getReceiverPhone() : "0912345678")
                .receiverFullAddress(request != null && request.getReceiverFullAddress() != null ? request.getReceiverFullAddress() : "Việt Nam")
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

        String paymentMethod = (request != null && request.getPaymentMethod() != null) ? request.getPaymentMethod() : "cod";
        PaymentTransaction transaction = PaymentTransaction.builder()
                .paymentMethod(paymentMethod)
                .amount(grandTotal)
                .status("pending")
                .build();
        invoice.addTransaction(transaction);

        Invoice saved = invoiceRepository.save(invoice);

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
