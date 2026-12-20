package com.lovetee.pos.service;

import com.lovetee.checkout.dto.AdminInvoiceDetailResponse;
import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.entity.InvoiceDetail;
import com.lovetee.checkout.entity.InvoiceStatus;
import com.lovetee.checkout.entity.PaymentTransaction;
import com.lovetee.checkout.repository.InvoiceRepository;
import com.lovetee.checkout.service.InvoiceCodeGenerator;
import com.lovetee.checkout.service.InvoiceStatusService;
import com.lovetee.checkout.service.InvoiceStockService;
import com.lovetee.checkout.service.ShopInvoiceService;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.inventory.dto.StockDtos.StockRow;
import com.lovetee.inventory.repository.StockQuery;
import com.lovetee.pos.dto.PosDtos.*;
import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.product.repository.ProductRepository;
import com.lovetee.product.repository.ProductVariantRepository;
import com.lovetee.product.service.ProductMapper;
import com.lovetee.product.service.VariantImages;
import com.lovetee.product.service.ProductPricing;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.staff.StaffAccessService;
import com.lovetee.staff.StaffAccessService.StaffMember;
import com.lovetee.voucher.dto.response.VoucherGiftResponse;
import com.lovetee.voucher.entity.VoucherChannel;
import com.lovetee.voucher.service.AppliedVoucher;
import com.lovetee.voucher.service.VoucherApplication;
import com.lovetee.voucher.service.VoucherService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Selling at the counter (staff, and admins: every admin has a staff profile). One shop, one stock, all of it at the
 * counter: the counter sells the stock on hand first. Online orders waiting for confirmation do not stop a sale; the quote
 * only tells the seller about them (Quote.reservedWarnings) so they can let the admin know. A sale is one transaction: invoice (pos, completed, paid)
 * + lines + payments + vouchers + stock (pos_sale movements, rows locked, any shortage cancels everything) + history.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class PosService {

    /** Methods accepted at the counter (CK_payment_transactions_method). */
    public static final Set<String> COUNTER_METHODS = Set.of("cash", "bank_transfer");
    /** Card at the counter: no longer accepted for new invoices (older invoices paid by card keep their label). */
    static final String CARD = "card_pos";
    /** Part of an exchange invoice paid by the goods the customer gave back (no money moves). */
    public static final String EXCHANGE = "exchange";
    static final String WALK_IN = "Khách lẻ";
    private static final int PRODUCT_LIMIT = 300;

    private final StaffAccessService staffAccessService;
    private final StockQuery stockQuery;
    private final ProductRepository productRepository;
    private final PosSaleHoldService saleHoldService;
    private final ProductVariantRepository variantRepository;
    private final ProductMapper productMapper;
    private final CustomerProfileRepository customerProfileRepository;
    private final VoucherService voucherService;
    private final InvoiceRepository invoiceRepository;
    private final InvoiceCodeGenerator invoiceCodeGenerator;
    private final InvoiceStockService invoiceStockService;
    private final InvoiceStatusService invoiceStatusService;
    private final ShopInvoiceService shopInvoiceService;
    private final PosTransferService posTransferService;
    private final PosShiftService shiftService;
    private final ProductPricing productPricing;
    private final Clock clock;

    // ---------------------------------------------------------------- catalogue

    /** Sellable products with their variants and stock. keyword: name or SKU. */
    @Transactional(readOnly = true)
    public List<PosProduct> products(AuthenticatedUser user, String keyword) {
        StaffMember seller = staffAccessService.sellerOf(user);
        List<StockRow> rows = stockQuery.search(StockQuery.Criteria.pos(keyword), 0, PRODUCT_LIMIT);
        Map<Long, List<StockRow>> byProduct = rows.stream()
                .collect(Collectors.groupingBy(StockRow::productId, LinkedHashMap::new, Collectors.toList()));
        Map<Long, Product> products = productRepository.findAllById(byProduct.keySet()).stream()
                .collect(Collectors.toMap(Product::getProductId, Function.identity()));
        ProductPricing pricing = productPricing;
        Map<Long, ProductVariant> entities = variantRepository.findAllById(
                        rows.stream().map(row -> row.variantId().longValue()).toList()).stream()
                .collect(Collectors.toMap(ProductVariant::getVariantId, Function.identity()));
        return byProduct.entrySet().stream().map(entry -> {
            List<PosVariant> variants = entry.getValue().stream()
                    .map(row -> toVariant(row, entities.get(row.variantId().longValue()), pricing)).toList();
            Product product = products.get(entry.getKey());
            boolean allowPair = product != null && Boolean.TRUE.equals(product.getAllowPair());
            ProductVariant cheapest = entry.getValue().stream().map(row -> entities.get(row.variantId().longValue()))
                    .filter(java.util.Objects::nonNull)
                    .min(Comparator.comparing(ProductVariant::getEffectivePrice)).orElse(null);
            ProductPricing.PairPrice pair = allowPair && cheapest != null ? pricing.pair(cheapest, cheapest) : null;
            return new PosProduct(entry.getKey(), entry.getValue().get(0).productName(),
                    product == null ? null : productMapper.thumbnailUrlOf(product),
                    variants.stream().map(PosVariant::price).min(Comparator.naturalOrder()).orElse(BigDecimal.ZERO),
                    variants.stream().map(PosVariant::price).max(Comparator.naturalOrder()).orElse(BigDecimal.ZERO),
                    entry.getValue().stream().mapToInt(StockRow::stock).sum(),
                    variants, allowPair, pair == null ? null : pair.price(), pair == null ? null : pair.original());
        }).toList();
    }

    /** Scanner / exact code: SKU of a sellable variant, with its stock. */
    @Transactional(readOnly = true)
    public PosVariant lookup(AuthenticatedUser user, String code) {
        StaffMember seller = staffAccessService.sellerOf(user);
        if (code == null || code.isBlank()) {
            throw new BadRequestException("Vui lòng nhập mã SKU");
        }
        ProductPricing pricing = productPricing;
        return stockQuery.findByCode(code)
                .map(row -> toVariant(row, variantRepository.findById(row.variantId().longValue()).orElse(null), pricing))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy sản phẩm có mã \"" + code.trim() + "\""));
    }

    // ---------------------------------------------------------------- order

    /** Prices, vouchers (refused codes with their reason) and totals of the counter cart, nothing saved. */
    @Transactional(readOnly = true)
    public Quote quote(AuthenticatedUser user, OrderRequest request) {
        StaffMember seller = staffAccessService.sellerOf(user);
        return price(seller, request, false).quote();
    }

    /**
     * Pays the counter cart: everything in one transaction, so a shortage of stock, a refused voucher or wrong
     * payments leave nothing behind. Returns the invoice (for the receipt).
     */
    public AdminInvoiceDetailResponse checkout(AuthenticatedUser user, OrderRequest request) {
        return toDetailOf(user, checkout(user, request, BigDecimal.ZERO));
    }

    private AdminInvoiceDetailResponse toDetailOf(AuthenticatedUser user, Invoice saved) {
        return shopInvoiceService.toDetail(saved, staffAccessService.sellerOf(user).isAdmin());
    }

    /**
     * The new invoice of an exchange (đổi hàng): exchangeCredit = value of the goods given back, paid as 'exchange'
     * (no money moves); request.payments cover only the rest. Same rules as a sale otherwise.
     */
    Invoice checkout(AuthenticatedUser user, OrderRequest request, BigDecimal exchangeCredit) {
        StaffMember seller = staffAccessService.sellerOf(user);
        // the sale's 30-minute hold: an expired one is paid only after the seller extends it
        saleHoldService.assertPayable(seller.staffId(), request.getHoldKey());
        // the sale is paid: its hold closes in this transaction (a failed payment rolls it back too)
        if (request.getHoldKey() != null && !request.getHoldKey().isBlank()) {
            saleHoldService.close(seller.staffId(), request.getHoldKey());
        }
        // the sale belongs to the seller's open shift (its cash goes into that drawer)
        Integer shiftId = shiftService.requireOpenShift(seller.staffId(), "bán hàng").getShiftId();
        Priced priced = price(seller, request, true);
        BigDecimal total = priced.quote().total();
        List<PaymentTransaction> payments = payments(request.getPayments(), total, exchangeCredit);
        LocalDateTime now = now();

        Invoice invoice = Invoice.builder()
                .invoiceCode(invoiceCodeGenerator.nextCode())
                .invoiceChannel("pos")
                .sellerStaffId(seller.staffId())
                .shiftId(shiftId)
                .customerId(priced.customer() == null ? null : priced.customer().getCustomerId())
                .buyerName(priced.customer() == null ? WALK_IN : priced.customer().getFullName())
                .buyerPhone(priced.customer() == null ? null : priced.customer().getPhone())
                .subtotalAmount(priced.quote().subtotal())
                .discountAmount(priced.quote().discount())
                .shippingFee(BigDecimal.ZERO)
                .grandTotal(total)
                .invoiceStatus(InvoiceStatus.COMPLETED.getCode())
                .paymentStatus("paid")
                .shippingStatus("not_required")
                .note(request.getNote() == null || request.getNote().isBlank() ? null : request.getNote().trim())
                .createdAt(now)
                .updatedAt(now)
                .completedAt(now)
                .build();
        priced.details().forEach(invoice::addDetail);
        // gift vouchers: their gift at 0 ₫ leaves the stock with the sale (the whole sale fails when it is short)
        voucherService.giftLines(priced.applied()).forEach(invoice::addDetail);
        payments.forEach(payment -> {
            payment.setPaidAt(now);
            invoice.addTransaction(payment);
        });
        Invoice saved = invoiceRepository.save(invoice);
        // a transfer paid by the counter QR is taken by this invoice (checked: paid, same amount, not used yet)
        for (PaymentLine line : request.getPayments() == null ? List.<PaymentLine>of() : request.getPayments()) {
            if (line.getTransferId() != null && "bank_transfer".equalsIgnoreCase(line.getMethod())) {
                posTransferService.useForInvoice(line.getTransferId(), line.getAmount(), saved.getInvoiceId().intValue());
            }
        }

        if (!priced.applied().isEmpty()) {
            voucherService.consume(priced.customer().getCustomerId().intValue(), saved.getInvoiceId().intValue(),
                    priced.quote().subtotal(), BigDecimal.ZERO, priced.applied());
        }
        invoiceStockService.deductForPosSale(saved, user.accountId());
        invoiceStatusService.recordCreation(saved, user.accountId(), "Bán tại quầy");
        log.info("POS invoice {} by staff {}: {}", saved.getInvoiceCode(), seller.staffId(), total);
        return saved;
    }

    /** Lines priced from the database (never from the client), merged per variant, and vouchers applied. */
    private Priced price(StaffMember seller, OrderRequest request, boolean strict) {
        // no walk-in sale: every counter invoice names its buyer (name + phone), found by phone or created on the spot
        if (strict && request.getCustomerId() == null) {
            throw new BadRequestException("Chọn khách hàng (tên + số điện thoại) trước khi thanh toán");
        }
        CustomerProfile customer = request.getCustomerId() == null ? null
                : customerProfileRepository.findById(request.getCustomerId())
                        .filter(profile -> profile.getDeletedAt() == null)
                        .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy khách hàng #" + request.getCustomerId()));
        Map<Integer, Integer> quantities = new TreeMap<>();
        for (OrderItem item : request.getItems()) {
            quantities.merge(item.getVariantId(), item.getQuantity(), Integer::sum);
        }
        List<OrderPair> pairs = request.getPairs() == null ? List.of() : request.getPairs();
        if (quantities.isEmpty() && pairs.isEmpty()) {
            throw new BadRequestException("Giỏ hàng đang trống");
        }
        ProductPricing pricing = productPricing;
        List<QuoteLine> lines = new ArrayList<>();
        List<InvoiceDetail> details = new ArrayList<>();
        // units of each variant in the whole cart (single shirts and pairs), for the reserved-stock warnings
        Map<Integer, Integer> units = new TreeMap<>(quantities);
        BigDecimal subtotal = BigDecimal.ZERO;
        for (Map.Entry<Integer, Integer> entry : quantities.entrySet()) {
            ProductVariant variant = sellableVariant(entry.getKey());
            int quantity = entry.getValue();
            ProductPricing.Price price = pricing.single(variant);
            BigDecimal unitPrice = price.price();
            BigDecimal lineTotal = unitPrice.multiply(BigDecimal.valueOf(quantity));
            subtotal = subtotal.add(lineTotal);
            lines.add(quoteLine(variant, unitPrice, quantity, lineTotal, price.original(), null, null));
            details.add(detail(variant, "", quantity, unitPrice, lineTotal, price.discounted() ? price.original() : null, null));
        }
        // pairs: two shirts of one product at the pair price split between them (the same rule as online)
        int pairIndex = 0;
        for (OrderPair pair : pairs) {
            pairIndex++;
            ProductVariant first = sellableVariant(pair.getFirstVariantId());
            ProductVariant second = sellableVariant(pair.getSecondVariantId());
            if (!first.getProduct().getProductId().equals(second.getProduct().getProductId())) {
                throw new BadRequestException("Hai áo của một cặp phải cùng một sản phẩm");
            }
            if (!Boolean.TRUE.equals(first.getProduct().getAllowPair())) {
                throw new BadRequestException("\"" + first.getProduct().getProductName() + "\" chưa mở bán theo cặp");
            }
            ProductPricing.PairPrice price = pricing.pair(first, second);
            String key = "pair-" + pairIndex;
            String group = java.util.UUID.randomUUID().toString();
            int count = pair.getQuantity();
            for (int shirt = 0; shirt < 2; shirt++) {
                ProductVariant variant = shirt == 0 ? first : second;
                BigDecimal share = shirt == 0 ? price.firstShare() : price.secondShare();
                BigDecimal lineTotal = share.multiply(BigDecimal.valueOf(count));
                subtotal = subtotal.add(lineTotal);
                units.merge(variant.getVariantId().intValue(), count, Integer::sum);
                lines.add(quoteLine(variant, share, count, lineTotal, variant.getEffectivePrice(), key, price.price()));
                details.add(detail(variant, "Áo cặp | ", count, share, lineTotal,
                        price.discounted() ? variant.getEffectivePrice() : null, group));
            }
        }
        List<ReservedWarning> warnings = new ArrayList<>();
        units.forEach((variantId, quantity) -> {
            StockRow row = stockQuery.findOne(variantId).orElse(null);
            int stock = row == null ? 0 : row.stock();
            int reserved = row == null ? 0 : row.reserved();
            if (reserved > 0 && stock - quantity < reserved) {
                ProductVariant variant = variantRepository.findById(variantId.longValue()).orElseThrow();
                warnings.add(new ReservedWarning(variantId, variant.getSku(), variant.getProduct().getProductName(),
                        variant.getSize(), variant.getColor(), stock, reserved, quantity));
            }
        });

        List<String> codes = request.getVoucherCodes() == null ? List.of()
                : request.getVoucherCodes().stream().filter(code -> code != null && !code.isBlank()).toList();
        if (!codes.isEmpty() && customer == null) {
            throw new BadRequestException("Chọn khách hàng (theo số điện thoại) để áp dụng voucher");
        }
        VoucherApplication vouchers = codes.isEmpty() ? new VoucherApplication(List.of(), List.of())
                : voucherService.applyCodes(customer.getCustomerId().intValue(), codes, subtotal, BigDecimal.ZERO, strict,
                        VoucherChannel.POS);
        List<QuoteGift> gifts = vouchers.applied().stream().filter(AppliedVoucher::hasGift).map(applied -> {
            VoucherGiftResponse gift = voucherService.giftOfVariant(applied.giftVariantId(), applied.giftQuantity());
            return new QuoteGift(applied.code(), applied.giftVariantId(), gift == null ? null : gift.sku(),
                    gift == null ? null : gift.name(), gift == null ? null : gift.imageUrl(), applied.giftQuantity());
        }).toList();
        BigDecimal discount = vouchers.totalDiscount().min(subtotal);
        Quote quote = new Quote(lines, subtotal, discount, subtotal.subtract(discount),
                vouchers.applied().stream().map(applied -> new QuoteVoucher(applied.code(), applied.discountType(),
                        applied.discountAmount())).toList(),
                vouchers.rejected().stream().map(rejected -> new QuoteRejected(rejected.code(), rejected.message())).toList(),
                customer == null ? null : customer.getCustomerId(),
                customer == null ? WALK_IN : customer.getFullName(),
                customer == null ? null : customer.getPhone(), warnings, gifts);
        return new Priced(quote, details, vouchers.applied(), customer);
    }

    private record Priced(Quote quote, List<InvoiceDetail> details, List<AppliedVoucher> applied, CustomerProfile customer) {
    }

    /** A variant the counter can still sell (active variant of an active, not deleted product). */
    private ProductVariant sellableVariant(Integer variantId) {
        return variantRepository.findById(variantId.longValue())
                .filter(found -> Boolean.TRUE.equals(found.getIsActive()) && found.getProduct() != null
                        && Boolean.TRUE.equals(found.getProduct().getIsActive()) && found.getProduct().getDeletedAt() == null)
                .orElseThrow(() -> new ConflictException("Sản phẩm #" + variantId + " không còn bán"));
    }

    private QuoteLine quoteLine(ProductVariant variant, BigDecimal unitPrice, int quantity, BigDecimal lineTotal,
                                BigDecimal originalUnitPrice, String pairKey, BigDecimal pairPrice) {
        StockRow row = stockQuery.findOne(variant.getVariantId().intValue()).orElse(null);
        return new QuoteLine(variant.getVariantId().intValue(), variant.getSku(), variant.getProduct().getProductName(),
                variant.getSize(), variant.getColor(), unitPrice, quantity, lineTotal, row == null ? 0 : row.stock(),
                row == null ? 0 : row.reserved(), originalUnitPrice, pairKey, pairPrice);
    }

    private static InvoiceDetail detail(ProductVariant variant, String prefix, int quantity, BigDecimal unitPrice,
                                        BigDecimal lineTotal, BigDecimal originalUnitPrice, String pairGroupId) {
        return InvoiceDetail.builder()
                .variant(variant)
                .productNameSnapshot(variant.getProduct().getProductName())
                .skuSnapshot(variant.getSku())
                .optionSnapshot(prefix + "Size: " + variant.getSize() + " | Màu: " + variant.getColor())
                .quantity(quantity)
                .unitPrice(unitPrice)
                .lineTotal(lineTotal)
                .originalUnitPrice(originalUnitPrice)
                .pairGroupId(pairGroupId)
                .build();
    }

    /**
     * Payments must add up exactly to the total; several methods may be combined. Cash: the money handed over must
     * cover the cash part, the change is computed. At most one line per method.
     */
    static List<PaymentTransaction> payments(List<PaymentLine> lines, BigDecimal total) {
        return payments(lines, total, BigDecimal.ZERO);
    }

    /** exchangeCredit: goods given back that pay part of an exchange invoice (method 'exchange', at most the total). */
    static List<PaymentTransaction> payments(List<PaymentLine> lines, BigDecimal total, BigDecimal exchangeCredit) {
        List<PaymentLine> given = lines == null ? List.of() : lines;
        BigDecimal credit = exchangeCredit == null ? BigDecimal.ZERO : exchangeCredit.min(total);
        if (total.subtract(credit).signum() > 0 && given.isEmpty()) {
            throw new BadRequestException("Vui lòng nhập thanh toán");
        }
        Set<String> methods = new HashSet<>();
        BigDecimal paid = credit;
        List<PaymentTransaction> payments = new ArrayList<>();
        if (credit.signum() > 0) {
            payments.add(PaymentTransaction.builder().paymentMethod(EXCHANGE).amount(credit).status("success")
                    .transactionNote("Trừ vào giá trị hàng khách trả").build());
        }
        for (PaymentLine line : given) {
            String method = line.getMethod() == null ? "" : line.getMethod().trim().toLowerCase(Locale.ROOT);
            if (CARD.equals(method)) {
                throw new BadRequestException("Cửa hàng không còn nhận thanh toán bằng thẻ, vui lòng chọn tiền mặt hoặc chuyển khoản");
            }
            if (!COUNTER_METHODS.contains(method)) {
                throw new BadRequestException("Phương thức thanh toán không hợp lệ: " + line.getMethod());
            }
            if (!methods.add(method)) {
                throw new BadRequestException("Mỗi phương thức thanh toán chỉ nhập một lần");
            }
            // a transfer is taken only from a counter QR the bank has reported paid (checked again at useForInvoice)
            if ("bank_transfer".equals(method) && line.getTransferId() == null) {
                throw new BadRequestException("Chuyển khoản tại quầy phải quét mã QR và ngân hàng báo đã nhận tiền");
            }
            if (line.getAmount() == null || line.getAmount().signum() <= 0) {
                throw new BadRequestException("Số tiền thanh toán phải lớn hơn 0");
            }
            PaymentTransaction payment = PaymentTransaction.builder()
                    .paymentMethod(method)
                    .amount(line.getAmount())
                    .status("success")
                    .transactionNote(line.getNote() == null || line.getNote().isBlank() ? null : line.getNote().trim())
                    .build();
            if ("cash".equals(method)) {
                BigDecimal cashGiven = line.getCashGiven() == null ? line.getAmount() : line.getCashGiven();
                if (cashGiven.compareTo(line.getAmount()) < 0) {
                    throw new BadRequestException("Tiền khách đưa ít hơn phần thanh toán tiền mặt");
                }
                payment.setCashGiven(cashGiven);
                payment.setChangeAmount(cashGiven.subtract(line.getAmount()));
            }
            paid = paid.add(line.getAmount());
            payments.add(payment);
        }
        if (paid.compareTo(total) != 0) {
            throw new BadRequestException(String.format("Tổng thanh toán (%s) phải bằng số tiền phải trả (%s)",
                    paid.stripTrailingZeros().toPlainString(), total.stripTrailingZeros().toPlainString()));
        }
        return payments;
    }

    /** Price now from the entity (sale applied, same rule as the shop); the row's price when the entity is missing. */
    private static PosVariant toVariant(StockRow row, ProductVariant variant, ProductPricing pricing) {
        ProductPricing.Price price = variant == null ? null : pricing.single(variant);
        return new PosVariant(row.variantId(), row.sku(), row.size(), row.color(),
                price == null ? row.price() : price.price(), row.stock(), row.reserved(),
                price == null ? row.price() : price.original(), VariantImages.imageOf(variant));
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
    }
}
