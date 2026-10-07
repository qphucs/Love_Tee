package com.lovetee.custom.mapper;

import com.lovetee.account.Account;
import com.lovetee.account.AccountRepository;
import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.entity.InvoiceStatus;
import com.lovetee.checkout.repository.InvoiceRepository;
import com.lovetee.couple.entity.Couple;
import com.lovetee.couple.repository.CoupleRepository;
import com.lovetee.custom.dto.response.CustomRequestDetailResponse;
import com.lovetee.custom.dto.response.CustomRequestHistoryResponse;
import com.lovetee.custom.dto.response.CustomRequestSummaryResponse;
import com.lovetee.custom.entity.CustomRequest;
import com.lovetee.custom.entity.CustomRequestHistory;
import com.lovetee.custom.entity.CustomRequestItem;
import com.lovetee.custom.entity.CustomRequestStatus;
import com.lovetee.custom.service.CustomRequestStatusPolicy;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.product.service.ProductMapper;
import com.lovetee.staff.StaffProfile;
import com.lovetee.staff.StaffProfileRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/** Builds custom request DTOs. Call inside a transaction (lazy product, items, variants). */
@Component
@RequiredArgsConstructor
public class CustomRequestMapper {

    private final ProductMapper productMapper;
    private final CoupleRepository coupleRepository;
    private final CustomerProfileRepository customerProfileRepository;
    private final InvoiceRepository invoiceRepository;
    private final AccountRepository accountRepository;
    private final StaffProfileRepository staffProfileRepository;

    public CustomRequestDetailResponse toDetail(CustomRequest request, CustomRequestStatusPolicy.Context context,
                                                CustomRequestStatusPolicy.Actor actor) {
        Invoice invoice = request.getInvoiceId() == null ? null : invoiceRepository.findById(request.getInvoiceId()).orElse(null);
        Map<Long, Integer> stock = productMapper.stockByVariantId(
                request.getItems().stream().map(CustomRequestItem::getVariant).toList());

        List<CustomRequestDetailResponse.Item> items = request.getItems().stream()
                .sorted(Comparator.comparing(CustomRequestItem::getDisplayOrder))
                .map(item -> toItem(item, stock.getOrDefault(item.getVariant().getVariantId(), 0)))
                .toList();
        BigDecimal goodsTotal = request.getItems().stream()
                .map(item -> item.getVariant().getEffectivePrice())
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        boolean quoted = request.getApprovedAt() != null;
        BigDecimal customFee = quoted ? request.getExtraFee() : request.getEstimatedFee();

        boolean staffView = actor != CustomRequestStatusPolicy.Actor.CUSTOMER;
        CustomRequestDetailResponse.CustomerInfo customer = null;
        if (staffView) {
            customer = customerProfileRepository.findById(request.getCustomerId())
                    .map(profile -> new CustomRequestDetailResponse.CustomerInfo(profile.getCustomerId(),
                            profile.getFullName(), profile.getPhone(), profile.getEmail()))
                    .orElse(null);
        }

        return CustomRequestDetailResponse.builder()
                .customRequestId(request.getCustomRequestId())
                .requestCode(request.getRequestCode())
                .status(request.getStatus().getCode())
                .statusLabel(request.getStatus().getLabel())
                .customerNote(request.getCustomerNote())
                .staffNote(request.getStaffNote())
                .estimatedFee(request.getEstimatedFee())
                .extraFee(request.getExtraFee())
                .isQuoted(quoted)
                .approvedAt(request.getApprovedAt())
                .quoteExpiresAt(request.getQuoteExpiresAt())
                .revisionCount(request.getRevisionCount())
                .createdAt(request.getCreatedAt())
                .updatedAt(request.getUpdatedAt())
                .product(toProductInfo(request.getProduct()))
                .items(items)
                .couple(request.getCoupleId() == null ? null : coupleRepository.findById(request.getCoupleId())
                        .map(couple -> new CustomRequestDetailResponse.CoupleInfo(couple.getCoupleId(),
                                couple.getCoupleName(), couple.getAnniversaryDate()))
                        .orElse(null))
                .customer(customer)
                .handledBy(request.getHandledByAccountId() == null ? null
                        : new CustomRequestDetailResponse.HandledBy(request.getHandledByAccountId(),
                                accountNames(List.of(request.getHandledByAccountId())).get(request.getHandledByAccountId())))
                .invoice(invoice == null ? null : toInvoiceInfo(invoice))
                .goodsTotal(goodsTotal)
                .estimatedTotal(goodsTotal.add(customFee))
                .allowedActions(CustomRequestStatusPolicy.allowedActions(context, actor).stream().map(Enum::name).toList())
                // Only staff who can start printing need to know why they cannot yet (pos_staff is view-only).
                .printingBlockedReason(actor == CustomRequestStatusPolicy.Actor.STAFF
                        ? CustomRequestStatusPolicy.printingBlockedReason(context) : null)
                .build();
    }

    /** Cards of a page; related customers, couples and invoices are loaded with one query each. */
    public List<CustomRequestSummaryResponse> toSummaries(List<CustomRequest> requests, boolean staffView) {
        Map<Long, CustomerProfile> customers = staffView
                ? customerProfileRepository.findAllById(distinct(requests, CustomRequest::getCustomerId)).stream()
                        .collect(Collectors.toMap(CustomerProfile::getCustomerId, Function.identity()))
                : Map.of();
        Map<Integer, Couple> couples = coupleRepository.findAllById(distinct(requests, CustomRequest::getCoupleId)).stream()
                .collect(Collectors.toMap(Couple::getCoupleId, Function.identity()));
        Map<Long, Invoice> invoices = invoiceRepository.findAllById(distinct(requests, CustomRequest::getInvoiceId)).stream()
                .collect(Collectors.toMap(Invoice::getInvoiceId, Function.identity()));
        LocalDateTime overdueBefore = LocalDateTime.now().minusHours(24);

        return requests.stream().map(request -> {
            CustomerProfile customer = customers.get(request.getCustomerId());
            Couple couple = request.getCoupleId() == null ? null : couples.get(request.getCoupleId());
            Invoice invoice = request.getInvoiceId() == null ? null : invoices.get(request.getInvoiceId());
            return CustomRequestSummaryResponse.builder()
                    .customRequestId(request.getCustomRequestId())
                    .requestCode(request.getRequestCode())
                    .status(request.getStatus().getCode())
                    .statusLabel(request.getStatus().getLabel())
                    .product(toProductInfo(request.getProduct()))
                    .items(request.getItems().stream()
                            .sorted(Comparator.comparing(CustomRequestItem::getDisplayOrder))
                            .map(CustomRequestMapper::toItemSummary)
                            .toList())
                    .estimatedFee(request.getEstimatedFee())
                    .extraFee(request.getExtraFee())
                    .quoteExpiresAt(request.getQuoteExpiresAt())
                    .coupleName(couple != null ? couple.getCoupleName() : null)
                    .customerName(customer != null ? customer.getFullName() : null)
                    .customerPhone(customer != null ? customer.getPhone() : null)
                    .invoiceCode(invoice != null ? invoice.getInvoiceCode() : null)
                    .invoiceStatus(invoice != null ? invoice.getInvoiceStatus() : null)
                    .isOverdue(staffView && request.getStatus() == CustomRequestStatus.SUBMITTED
                            && request.getCreatedAt() != null && request.getCreatedAt().isBefore(overdueBefore))
                    .createdAt(request.getCreatedAt())
                    .updatedAt(request.getUpdatedAt())
                    .build();
        }).toList();
    }

    public List<CustomRequestHistoryResponse> toHistories(List<CustomRequestHistory> histories) {
        Map<Integer, String> names = accountNames(histories.stream()
                .map(CustomRequestHistory::getChangedByAccountId).filter(Objects::nonNull).distinct().toList());
        return histories.stream().map(history -> new CustomRequestHistoryResponse(
                history.getHistoryId(),
                history.getStatusFrom(),
                history.getStatusTo(),
                CustomRequestStatus.fromCode(history.getStatusTo()).map(CustomRequestStatus::getLabel).orElse(history.getStatusTo()),
                history.getNote(),
                history.getChangedByAccountId() == null ? null
                        : new CustomRequestDetailResponse.HandledBy(history.getChangedByAccountId(),
                                names.get(history.getChangedByAccountId())),
                history.getCreatedAt())).toList();
    }

    public CustomRequestDetailResponse.ProductInfo toProductInfo(Product product) {
        if (product == null) {
            return null;
        }
        return new CustomRequestDetailResponse.ProductInfo(product.getProductId(), product.getProductName(),
                productMapper.thumbnailUrlOf(product));
    }

    /** Display name per account: staff full name, customer full name, otherwise the email. */
    private Map<Integer, String> accountNames(Collection<Integer> accountIds) {
        Map<Integer, String> names = new HashMap<>();
        for (Integer accountId : accountIds) {
            String name = staffProfileRepository.findByAccount_AccountId(accountId).map(StaffProfile::getFullName)
                    .or(() -> customerProfileRepository.findByAccountId(accountId).map(CustomerProfile::getFullName))
                    .or(() -> accountRepository.findById(accountId).map(Account::getEmail))
                    .orElse("Tài khoản #" + accountId);
            names.put(accountId, name);
        }
        return names;
    }

    private static CustomRequestDetailResponse.Item toItem(CustomRequestItem item, int stockQuantity) {
        ProductVariant variant = item.getVariant();
        return CustomRequestDetailResponse.Item.builder()
                .itemId(item.getItemId())
                .displayOrder(item.getDisplayOrder())
                .wearerLabel(item.getWearerLabel())
                .variant(new CustomRequestDetailResponse.Variant(variant.getVariantId(), variant.getSku(), variant.getSize(),
                        variant.getColor(), variant.getGender(), variant.getEffectivePrice(), stockQuantity,
                        stockQuantity > 0, variant.getIsActive()))
                .customType(item.getCustomType().getCode())
                .customTypeLabel(item.getCustomType().getLabel())
                .placement(item.getPlacement().getCode())
                .placementLabel(item.getPlacement().getLabel())
                .textContent(item.getTextContent())
                .fontStyle(item.getFontStyle())
                .textColor(item.getTextColor())
                .imageUrl(item.getImageUrl())
                .previewUrl(item.getPreviewUrl())
                .estimatedItemFee(item.getEstimatedItemFee())
                .build();
    }

    private static CustomRequestSummaryResponse.ItemSummary toItemSummary(CustomRequestItem item) {
        ProductVariant variant = item.getVariant();
        return new CustomRequestSummaryResponse.ItemSummary(item.getDisplayOrder(), item.getWearerLabel(),
                variant.getSize(), variant.getColor(), item.getCustomType().getCode(), item.getPlacement().getCode(),
                item.getTextContent(), item.getFontStyle(), item.getTextColor(), item.getImageUrl(), item.getPreviewUrl());
    }

    private static CustomRequestDetailResponse.InvoiceInfo toInvoiceInfo(Invoice invoice) {
        return new CustomRequestDetailResponse.InvoiceInfo(invoice.getInvoiceId(), invoice.getInvoiceCode(),
                invoice.getInvoiceStatus(),
                InvoiceStatus.fromCode(invoice.getInvoiceStatus()).map(InvoiceStatus::getLabel).orElse(invoice.getInvoiceStatus()),
                invoice.getPaymentStatus(), InvoiceStatus.isInEffect(invoice.getInvoiceStatus()));
    }

    private static <T> List<T> distinct(List<CustomRequest> requests, Function<CustomRequest, T> getter) {
        return requests.stream().map(getter).filter(Objects::nonNull).distinct().toList();
    }
}
