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
import com.lovetee.inventory.repository.StoreStockQuery;
import com.lovetee.pos.dto.PosDtos.*;
import com.lovetee.pos.entity.PosShift;
import com.lovetee.pos.repository.PosShiftRepository;
import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.product.repository.ProductRepository;
import com.lovetee.product.repository.ProductVariantRepository;
import com.lovetee.product.service.ProductMapper;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.staff.StoreAccessService;
import com.lovetee.staff.StoreAccessService.StoreTeamMember;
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
 * Selling at the counter (staff, and admins with a staff profile). The store is always the seller's store from
 * staff_profiles. A sale is one transaction: invoice (pos, completed, paid) + lines + payments + vouchers + stock
 * (pos_sale movements, rows locked, any shortage cancels everything) + history.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class PosService {

    /** Methods accepted at the counter (CK_payment_transactions_method). */
    public static final Set<String> COUNTER_METHODS = Set.of("cash", "bank_transfer", "card_pos");
    static final String WALK_IN = "Khách lẻ";
    private static final int PRODUCT_LIMIT = 300;

    private final PosShiftRepository shiftRepository;
    private final StoreAccessService storeAccessService;
    private final StoreStockQuery stockQuery;
    private final ProductRepository productRepository;
    private final ProductVariantRepository variantRepository;
    private final ProductMapper productMapper;
    private final CustomerProfileRepository customerProfileRepository;
    private final VoucherService voucherService;
    private final InvoiceRepository invoiceRepository;
    private final InvoiceCodeGenerator invoiceCodeGenerator;
    private final InvoiceStockService invoiceStockService;
    private final InvoiceStatusService invoiceStatusService;
    private final ShopInvoiceService shopInvoiceService;
    private final Clock clock;

    // ---------------------------------------------------------------- shifts

    /** The open shift of the signed-in seller, or null. */
    @Transactional(readOnly = true)
    public ShiftView currentShift(AuthenticatedUser user) {
        StoreTeamMember seller = storeAccessService.sellerOf(user);
        return shiftRepository.findOpenByStaffId(seller.staffId()).map(shift -> view(shift, seller)).orElse(null);
    }

    public ShiftView openShift(AuthenticatedUser user, OpenShiftRequest request) {
        StoreTeamMember seller = storeAccessService.sellerOf(user);
        if (shiftRepository.findOpenByStaffId(seller.staffId()).isPresent()) {
            throw new ConflictException("Bạn đang có một ca chưa đóng. Hãy đóng ca đó trước khi mở ca mới.");
        }
        // UX_pos_shifts_staff_open is the last guard against a double click
        PosShift shift = shiftRepository.saveAndFlush(PosShift.builder()
                .storeId(seller.storeId())
                .staffId(seller.staffId())
                .openedAt(now())
                .initialCash(request.getInitialCash())
                .build());
        log.info("Staff {} opened shift {} in store {} with {}", seller.staffId(), shift.getShiftId(), seller.storeId(),
                request.getInitialCash());
        return view(shift, seller);
    }

    /** Closes the seller's own shift: expected cash is computed, the counted cash and the note are recorded. */
    public ShiftView closeShift(AuthenticatedUser user, Integer shiftId, CloseShiftRequest request) {
        StoreTeamMember seller = storeAccessService.sellerOf(user);
        PosShift shift = shiftRepository.findForUpdate(shiftId)
                .filter(found -> Objects.equals(found.getStaffId(), seller.staffId()))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy ca #" + shiftId));
        if (!shift.isOpen()) {
            throw new ConflictException("Ca này đã đóng");
        }
        shift.setExpectedCash(shift.getInitialCash().add(shiftRepository.cashOf(shiftId)));
        shift.setActualCash(request.getActualCash());
        shift.setNote(request.getNote() == null || request.getNote().isBlank() ? null : request.getNote().trim());
        shift.setClosedAt(now());
        shiftRepository.save(shift);
        log.info("Staff {} closed shift {}: expected {}, actual {}", seller.staffId(), shiftId, shift.getExpectedCash(),
                shift.getActualCash());
        return view(shift, seller);
    }

    // ---------------------------------------------------------------- catalogue

    /** Sellable products with their variants and the stock of the seller's store. keyword: name, SKU or barcode. */
    @Transactional(readOnly = true)
    public List<PosProduct> products(AuthenticatedUser user, String keyword) {
        StoreTeamMember seller = storeAccessService.sellerOf(user);
        List<StockRow> rows = stockQuery.search(seller.storeId(), keyword, StoreStockQuery.Filter.ALL, true, 0, PRODUCT_LIMIT);
        Map<Long, List<StockRow>> byProduct = rows.stream()
                .collect(Collectors.groupingBy(StockRow::productId, LinkedHashMap::new, Collectors.toList()));
        Map<Long, Product> products = productRepository.findAllById(byProduct.keySet()).stream()
                .collect(Collectors.toMap(Product::getProductId, Function.identity()));
        return byProduct.entrySet().stream().map(entry -> {
            List<StockRow> variants = entry.getValue();
            Product product = products.get(entry.getKey());
            return new PosProduct(entry.getKey(), variants.get(0).productName(),
                    product == null ? null : productMapper.thumbnailUrlOf(product),
                    variants.stream().map(StockRow::price).min(Comparator.naturalOrder()).orElse(BigDecimal.ZERO),
                    variants.stream().map(StockRow::price).max(Comparator.naturalOrder()).orElse(BigDecimal.ZERO),
                    variants.stream().mapToInt(StockRow::stock).sum(),
                    variants.stream().map(PosService::toVariant).toList());
        }).toList();
    }

    /** Scanner / exact code: SKU or barcode of a sellable variant, with the stock of the seller's store. */
    @Transactional(readOnly = true)
    public PosVariant lookup(AuthenticatedUser user, String code) {
        StoreTeamMember seller = storeAccessService.sellerOf(user);
        if (code == null || code.isBlank()) {
            throw new BadRequestException("Vui lòng nhập mã SKU hoặc mã vạch");
        }
        return stockQuery.findByCode(seller.storeId(), code).map(PosService::toVariant)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy sản phẩm có mã \"" + code.trim() + "\""));
    }

    // ---------------------------------------------------------------- order

    /** Prices, vouchers (refused codes with their reason) and totals of the counter cart, nothing saved. */
    @Transactional(readOnly = true)
    public Quote quote(AuthenticatedUser user, OrderRequest request) {
        StoreTeamMember seller = storeAccessService.sellerOf(user);
        return price(seller, request, false).quote();
    }

    /**
     * Pays the counter cart: everything in one transaction, so a shortage of stock, a refused voucher or wrong
     * payments leave nothing behind. Returns the invoice (for the receipt).
     */
    public AdminInvoiceDetailResponse checkout(AuthenticatedUser user, OrderRequest request) {
        StoreTeamMember seller = storeAccessService.sellerOf(user);
        PosShift shift = shiftRepository.findOpenByStaffId(seller.staffId())
                .flatMap(open -> shiftRepository.findForUpdate(open.getShiftId()))
                .filter(PosShift::isOpen)
                .orElseThrow(() -> new ConflictException("Chưa mở ca: hãy mở ca trước khi bán hàng"));
        Priced priced = price(seller, request, true);
        BigDecimal total = priced.quote().total();
        List<PaymentTransaction> payments = payments(request.getPayments(), total);
        LocalDateTime now = now();

        Invoice invoice = Invoice.builder()
                .invoiceCode(invoiceCodeGenerator.nextCode())
                .invoiceChannel("pos")
                .storeId(seller.storeId())
                .sellerStaffId(seller.staffId())
                .shiftId(shift.getShiftId())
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
                .build();
        priced.details().forEach(invoice::addDetail);
        payments.forEach(payment -> {
            payment.setPaidAt(now);
            invoice.addTransaction(payment);
        });
        Invoice saved = invoiceRepository.save(invoice);

        if (!priced.applied().isEmpty()) {
            voucherService.consume(priced.customer().getCustomerId().intValue(), saved.getInvoiceId().intValue(),
                    priced.quote().subtotal(), BigDecimal.ZERO, priced.applied());
        }
        invoiceStockService.deductForPosSale(saved, seller.storeId(), user.accountId());
        invoiceStatusService.recordCreation(saved, user.accountId(), "Bán tại quầy");
        log.info("POS invoice {} by staff {} in store {}: {}", saved.getInvoiceCode(), seller.staffId(), seller.storeId(), total);
        return shopInvoiceService.toDetail(saved, storeAccessService.memberOf(user));
    }

    /** Lines priced from the database (never from the client), merged per variant, and vouchers applied. */
    private Priced price(StoreTeamMember seller, OrderRequest request, boolean strict) {
        CustomerProfile customer = request.getCustomerId() == null ? null
                : customerProfileRepository.findById(request.getCustomerId())
                        .filter(profile -> profile.getDeletedAt() == null)
                        .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy khách hàng #" + request.getCustomerId()));
        Map<Integer, Integer> quantities = new TreeMap<>();
        for (OrderItem item : request.getItems()) {
            quantities.merge(item.getVariantId(), item.getQuantity(), Integer::sum);
        }
        if (quantities.isEmpty()) {
            throw new BadRequestException("Giỏ hàng đang trống");
        }
        List<QuoteLine> lines = new ArrayList<>();
        List<InvoiceDetail> details = new ArrayList<>();
        BigDecimal subtotal = BigDecimal.ZERO;
        for (Map.Entry<Integer, Integer> entry : quantities.entrySet()) {
            ProductVariant variant = variantRepository.findById(entry.getKey().longValue())
                    .filter(found -> Boolean.TRUE.equals(found.getIsActive()) && found.getProduct() != null
                            && Boolean.TRUE.equals(found.getProduct().getIsActive()) && found.getProduct().getDeletedAt() == null)
                    .orElseThrow(() -> new ConflictException("Sản phẩm #" + entry.getKey() + " không còn bán"));
            int quantity = entry.getValue();
            BigDecimal unitPrice = variant.getEffectivePrice();
            BigDecimal lineTotal = unitPrice.multiply(BigDecimal.valueOf(quantity));
            subtotal = subtotal.add(lineTotal);
            int stock = stockQuery.findOne(seller.storeId(), entry.getKey()).map(StockRow::stock).orElse(0);
            lines.add(new QuoteLine(entry.getKey(), variant.getSku(), variant.getProduct().getProductName(), variant.getSize(),
                    variant.getColor(), unitPrice, quantity, lineTotal, stock));
            details.add(InvoiceDetail.builder()
                    .variant(variant)
                    .productNameSnapshot(variant.getProduct().getProductName())
                    .skuSnapshot(variant.getSku())
                    .optionSnapshot("Size: " + variant.getSize() + " | Màu: " + variant.getColor())
                    .quantity(quantity)
                    .unitPrice(unitPrice)
                    .lineTotal(lineTotal)
                    .build());
        }

        List<String> codes = request.getVoucherCodes() == null ? List.of()
                : request.getVoucherCodes().stream().filter(code -> code != null && !code.isBlank()).toList();
        if (!codes.isEmpty() && customer == null) {
            throw new BadRequestException("Chọn khách hàng (theo số điện thoại) để áp dụng voucher");
        }
        VoucherApplication vouchers = codes.isEmpty() ? new VoucherApplication(List.of(), List.of())
                : voucherService.applyCodes(customer.getCustomerId().intValue(), codes, subtotal, BigDecimal.ZERO, strict);
        BigDecimal discount = vouchers.totalDiscount().min(subtotal);
        Quote quote = new Quote(lines, subtotal, discount, subtotal.subtract(discount),
                vouchers.applied().stream().map(applied -> new QuoteVoucher(applied.code(), applied.discountType(),
                        applied.discountAmount())).toList(),
                vouchers.rejected().stream().map(rejected -> new QuoteRejected(rejected.code(), rejected.message())).toList(),
                customer == null ? null : customer.getCustomerId(),
                customer == null ? WALK_IN : customer.getFullName(),
                customer == null ? null : customer.getPhone());
        return new Priced(quote, details, vouchers.applied(), customer);
    }

    private record Priced(Quote quote, List<InvoiceDetail> details, List<AppliedVoucher> applied, CustomerProfile customer) {
    }

    /**
     * Payments must add up exactly to the total; several methods may be combined. Cash: the money handed over must
     * cover the cash part, the change is computed. At most one line per method.
     */
    static List<PaymentTransaction> payments(List<PaymentLine> lines, BigDecimal total) {
        List<PaymentLine> given = lines == null ? List.of() : lines;
        if (total.signum() > 0 && given.isEmpty()) {
            throw new BadRequestException("Vui lòng nhập thanh toán");
        }
        Set<String> methods = new HashSet<>();
        BigDecimal paid = BigDecimal.ZERO;
        List<PaymentTransaction> payments = new ArrayList<>();
        for (PaymentLine line : given) {
            String method = line.getMethod() == null ? "" : line.getMethod().trim().toLowerCase(Locale.ROOT);
            if (!COUNTER_METHODS.contains(method)) {
                throw new BadRequestException("Phương thức thanh toán không hợp lệ: " + line.getMethod());
            }
            if (!methods.add(method)) {
                throw new BadRequestException("Mỗi phương thức thanh toán chỉ nhập một lần");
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

    private ShiftView view(PosShift shift, StoreTeamMember seller) {
        Map<String, BigDecimal> payments = new TreeMap<>();
        for (Object[] row : shiftRepository.paymentsByMethod(shift.getShiftId())) {
            payments.put((String) row[0], (BigDecimal) row[1]);
        }
        Object[] sales = shiftRepository.salesOf(shift.getShiftId()).stream().findFirst().orElse(new Object[]{0, BigDecimal.ZERO});
        BigDecimal cash = payments.getOrDefault("cash", BigDecimal.ZERO);
        BigDecimal expected = shift.isOpen() ? shift.getInitialCash().add(cash) : shift.getExpectedCash();
        BigDecimal difference = shift.isOpen() || shift.getActualCash() == null ? null
                : shift.getActualCash().subtract(shift.getExpectedCash());
        return new ShiftView(shift.getShiftId(), shift.getStoreId(), seller.store() == null ? null : seller.store().getStoreName(),
                shift.getStaffId(), seller.staffName(), shift.getOpenedAt(), shift.getClosedAt(), shift.getInitialCash(), cash,
                expected, shift.getActualCash(), difference, ((Number) sales[0]).longValue(),
                sales[1] == null ? BigDecimal.ZERO : (BigDecimal) sales[1], payments, shift.getNote(), shift.isOpen());
    }

    private static PosVariant toVariant(StockRow row) {
        return new PosVariant(row.variantId(), row.sku(), row.barcode(), row.size(), row.color(), row.price(), row.stock());
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
    }
}
