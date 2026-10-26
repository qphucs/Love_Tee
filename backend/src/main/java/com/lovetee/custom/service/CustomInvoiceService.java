package com.lovetee.custom.service;

import com.lovetee.checkout.dto.CustomRequestInvoiceDraft;
import com.lovetee.checkout.dto.InvoiceTotals;
import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.service.InvoiceWalletPayments;
import com.lovetee.checkout.service.CheckoutService;
import com.lovetee.checkout.service.InvoiceService;
import com.lovetee.myaccount.service.MyAddressService;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.custom.dto.request.CustomCheckoutRequest;
import com.lovetee.custom.dto.response.CustomCheckoutPreviewResponse;
import com.lovetee.custom.dto.response.CustomInvoiceCreatedResponse;
import com.lovetee.custom.entity.CustomFont;
import com.lovetee.custom.entity.CustomRequest;
import com.lovetee.custom.entity.CustomRequestItem;
import com.lovetee.custom.repository.CustomRequestRepository;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.notification.entity.NotificationRefType;
import com.lovetee.notification.entity.NotificationType;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.product.service.ProductMapper;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.voucher.dto.response.AvailableVoucherResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;

/**
 * Ordering an approved custom request directly (no cart). Every check runs on the locked request row:
 * approved, own request, quote still valid, no invoice in effect, every shirt variant on sale and in stock.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class CustomInvoiceService {

    private static final String COD = "cod";

    private final CustomRequestRepository customRequestRepository;
    private final CustomerProfileRepository customerProfileRepository;
    private final InvoiceService invoiceService;
    private final CheckoutService checkoutService;
    private final CustomRequestWorkflow workflow;
    private final NotificationService notificationService;
    private final ProductMapper productMapper;
    private final MyAddressService myAddressService;

    @Transactional(readOnly = true)
    public CustomCheckoutPreviewResponse preview(AuthenticatedUser user, Long customRequestId, CustomCheckoutRequest body) {
        CustomRequest request = customRequestRepository.findByCustomRequestIdAndCustomerId(customRequestId, user.customerId())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy yêu cầu custom"));
        ensureCanOrder(request);
        CustomCheckoutRequest checkout = body == null ? new CustomCheckoutRequest() : body;
        InvoiceTotals totals = totalsOf(request, checkout.getVoucherCode());

        List<CustomCheckoutPreviewResponse.Item> items = sortedItems(request).stream()
                .map(item -> new CustomCheckoutPreviewResponse.Item(item.getItemId(), item.getDisplayOrder(),
                        item.getWearerLabel(), request.getProduct().getProductName(), item.getVariant().getSize(),
                        item.getVariant().getColor(), item.getVariant().getEffectivePrice()))
                .toList();
        CustomCheckoutPreviewResponse.AppliedVoucher voucher = totals.appliedVouchers().stream().findFirst()
                .map(applied -> new CustomCheckoutPreviewResponse.AppliedVoucher(applied.getCustomerVoucherId(),
                        applied.getCode(), applied.getDiscountAmount()))
                .orElse(null);
        CustomerProfile profile = customerProfileRepository.findById(request.getCustomerId()).orElse(null);
        CustomCheckoutPreviewResponse.Receiver receiver = new CustomCheckoutPreviewResponse.Receiver(
                firstNonBlank(checkout.getReceiverName(), profile != null ? profile.getFullName() : null),
                firstNonBlank(checkout.getReceiverPhone(), profile != null ? profile.getPhone() : null),
                firstNonBlank(checkout.getReceiverFullAddress(), null));

        return new CustomCheckoutPreviewResponse(items, totals.subtotalAmount(), totals.customizationFee(),
                totals.discountAmount(), totals.shippingFee(), totals.grandTotal(), request.getQuoteExpiresAt(),
                voucher, receiver);
    }

    @Transactional(readOnly = true)
    public List<AvailableVoucherResponse> voucherOptions(AuthenticatedUser user, Long customRequestId) {
        CustomRequest request = customRequestRepository.findByCustomRequestIdAndCustomerId(customRequestId, user.customerId())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy yêu cầu custom"));
        ensureCanOrder(request);
        BigDecimal goods = request.getItems().stream().map(item -> item.getVariant().getEffectivePrice())
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        return checkoutService.voucherOptions(request.getCustomerId(), goods);
    }

    public CustomInvoiceCreatedResponse createInvoice(AuthenticatedUser user, Long customRequestId, CustomCheckoutRequest body) {
        CustomRequest request = customRequestRepository.findForUpdate(customRequestId)
                .filter(found -> Objects.equals(found.getCustomerId(), user.customerId()))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy yêu cầu custom"));
        ensureCanOrder(request);
        if (body.getPaymentMethod() != null && !COD.equals(body.getPaymentMethod())
                && !InvoiceWalletPayments.WALLET.equals(body.getPaymentMethod())) {
            throw new BadRequestException("Đơn áo custom thanh toán khi nhận hàng (COD), có thể trả trước một phần hoặc toàn bộ bằng Ví LoveTee");
        }

        List<CustomRequestInvoiceDraft.Line> lines = sortedItems(request).stream()
                .map(item -> CustomRequestInvoiceDraft.Line.builder()
                        .variant(item.getVariant())
                        .customRequestId(request.getCustomRequestId())
                        .customRequestItemId(item.getItemId())
                        .productNameSnapshot("Áo custom - " + request.getProduct().getProductName())
                        .optionSnapshot(optionSnapshot(request, item))
                        .unitPrice(item.getVariant().getEffectivePrice())
                        .build())
                .toList();

        if (body.getAddressId() != null) {
            MyAddressService.Receiver receiver = myAddressService.receiverOf(request.getCustomerId(), body.getAddressId());
            body.setReceiverName(receiver.name());
            body.setReceiverPhone(receiver.phone());
            body.setReceiverFullAddress(receiver.fullAddress());
        }
        Invoice invoice = invoiceService.createInvoiceFromCustomRequest(CustomRequestInvoiceDraft.builder()
                .customerId(request.getCustomerId())
                .coupleId(request.getCoupleId())
                .actorAccountId(user.accountId())
                .receiverName(body.getReceiverName())
                .receiverPhone(body.getReceiverPhone())
                .receiverFullAddress(body.getReceiverFullAddress())
                .paymentMethod(InvoiceWalletPayments.WALLET.equals(body.getPaymentMethod()) ? InvoiceWalletPayments.WALLET : COD)
                .walletAmount(body.getWalletAmount())
                .note(body.getNote() == null || body.getNote().isBlank() ? null : body.getNote().trim())
                .customizationFee(request.getExtraFee())
                .voucherCodes(voucherCodes(body.getVoucherCode()))
                .lines(lines)
                .historyNote("Tạo từ yêu cầu custom " + request.getRequestCode())
                .build());

        request.setInvoiceId(invoice.getInvoiceId());
        workflow.recordEvent(request, user.accountId(), "Khách đã đặt hàng " + invoice.getInvoiceCode());
        notificationService.notifyStaff(NotificationType.INVOICE_STATUS,
                "Khách đã đặt hàng áo custom " + request.getRequestCode(),
                "Hóa đơn " + invoice.getInvoiceCode() + " đang chờ xác nhận",
                NotificationRefType.CUSTOM_REQUEST, request.getCustomRequestId());
        log.info("Custom request {} ordered with invoice {}", request.getRequestCode(), invoice.getInvoiceCode());

        return new CustomInvoiceCreatedResponse(invoice.getInvoiceId(), invoice.getInvoiceCode(),
                invoice.getInvoiceStatus(), invoice.getPaymentStatus(), invoice.getGrandTotal());
    }

    /** Status / quote / invoice rules (409) followed by availability of every shirt (409). */
    private void ensureCanOrder(CustomRequest request) {
        CustomRequestStatusPolicy.requireAllowed(workflow.contextOf(request), CustomRequestStatusPolicy.Actor.CUSTOMER,
                CustomRequestStatusPolicy.Action.CREATE_INVOICE);
        List<ProductVariant> variants = request.getItems().stream().map(CustomRequestItem::getVariant).toList();
        Map<Long, Integer> stock = productMapper.availableByVariantId(variants);
        for (CustomRequestItem item : sortedItems(request)) {
            ProductVariant variant = item.getVariant();
            if (!Boolean.TRUE.equals(variant.getIsActive())) {
                throw new ConflictException("Áo " + item.getDisplayOrder() + " (size " + variant.getSize() + ", màu "
                        + variant.getColor() + ") đã ngừng bán. Vui lòng liên hệ shop.");
            }
            if (stock.getOrDefault(variant.getVariantId(), 0) <= 0) {
                throw new ConflictException("Áo " + item.getDisplayOrder() + " (size " + variant.getSize() + ", màu "
                        + variant.getColor() + ") đã hết hàng. Vui lòng liên hệ shop.");
            }
        }
    }

    private InvoiceTotals totalsOf(CustomRequest request, String voucherCode) {
        BigDecimal goods = request.getItems().stream().map(item -> item.getVariant().getEffectivePrice())
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        return invoiceService.calculateTotals(request.getCustomerId(), goods, request.getExtraFee(),
                voucherCodes(voucherCode), true);
    }

    /** One optional code; it is validated by the voucher module like a cart checkout code. */
    private static List<String> voucherCodes(String voucherCode) {
        return voucherCode == null || voucherCode.isBlank() ? List.of() : List.of(voucherCode.trim());
    }

    /** "{requestCode} #{order} {wearer} | Size M | Màu Hồng | In Giữa ngực trước | Chữ: "..." | Pacifico | Có hình" */
    static String optionSnapshot(CustomRequest request, CustomRequestItem item) {
        StringBuilder text = new StringBuilder();
        text.append(request.getRequestCode()).append(" #").append(item.getDisplayOrder());
        if (item.getWearerLabel() != null) {
            text.append(' ').append(item.getWearerLabel());
        }
        text.append(" | Size ").append(item.getVariant().getSize())
                .append(" | Màu ").append(item.getVariant().getColor())
                .append(" | ").append(item.getCustomType().getLabel()).append(' ').append(item.getPlacement().getLabel());
        if (item.getTextContent() != null) {
            text.append(" | Chữ: \"").append(item.getTextContent()).append('"');
            CustomFont.fromKey(item.getFontStyle())
                    .ifPresent(font -> text.append(" | ").append(font.getLabel()));
        }
        if (item.getImageUrl() != null) {
            text.append(" | Có hình");
        }
        return text.length() <= 255 ? text.toString() : text.substring(0, 255);
    }

    private static List<CustomRequestItem> sortedItems(CustomRequest request) {
        return request.getItems().stream().sorted(Comparator.comparing(CustomRequestItem::getDisplayOrder)).toList();
    }

    private static String firstNonBlank(String first, String second) {
        return first != null && !first.isBlank() ? first.trim() : second;
    }

}
