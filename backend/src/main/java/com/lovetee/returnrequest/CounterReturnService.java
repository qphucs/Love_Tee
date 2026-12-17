package com.lovetee.returnrequest;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.repository.InvoiceRepository;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ForbiddenException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.Masking;
import com.lovetee.common.util.MoneyFormat;
import com.lovetee.common.util.Paging;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.notification.entity.NotificationRefType;
import com.lovetee.notification.entity.NotificationType;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.pos.dto.PosDtos.OrderItem;
import com.lovetee.pos.dto.PosReturnDtos;
import com.lovetee.pos.service.OnlineReturnService;
import com.lovetee.pos.service.PosReturnService;
import com.lovetee.pos.service.PosShiftService;
import com.lovetee.returnrequest.CounterReturnDtos.*;
import com.lovetee.returnrequest.ReturnRequestDtos.View;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.staff.StaffAccessService;
import com.lovetee.staff.StaffAccessService.StaffMember;
import com.lovetee.wallet.entity.CustomerBankAccount;
import com.lovetee.wallet.repository.CustomerBankAccountRepository;
import com.lovetee.wallet.service.BankAccountService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.*;

/**
 * Returns and exchanges at the counter, always approved by the admin first:
 * <ol>
 *   <li>the seller (with an open shift) looks the invoice up — sold at the counter or online and delivered, within
 *       7 days — and sends a request: units, defective ones, a free-text reason, cash or transfer, exchange goods;</li>
 *   <li>the admin approves or rejects it on the admin screen (ReturnRequestService.decide);</li>
 *   <li>a seller with an open shift completes it: only then do the goods come back to stock (defective ones are
 *       disposed), the money leaves the drawer of that shift or a refund slip waits for the shop's transfer, and the
 *       exchange invoice is made at today's prices (the customer pays the difference when it costs more).</li>
 * </ol>
 * One open request per invoice; every step locks the request row, so nothing is done twice.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class CounterReturnService {

    private static final Set<String> METHODS = Set.of("cash", "bank_transfer");

    private final ReturnRequestRepository repository;
    private final ReturnRequestService requestService;
    private final InvoiceRepository invoiceRepository;
    private final PosReturnService posReturnService;
    private final OnlineReturnService onlineReturnService;
    private final PosShiftService shiftService;
    private final StaffAccessService staffAccessService;
    private final CustomerProfileRepository customerProfileRepository;
    private final CustomerBankAccountRepository bankAccountRepository;
    private final BankAccountService bankAccountService;
    private final NotificationService notificationService;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    // ---------------------------------------------------------------- look up

    @Transactional(readOnly = true)
    public Lookup lookup(AuthenticatedUser user, String invoiceCode) {
        staffAccessService.sellerOf(user);
        String code = invoiceCode == null ? "" : invoiceCode.trim().toUpperCase(Locale.ROOT);
        Invoice invoice = invoiceRepository.findByInvoiceCode(code)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy hoá đơn " + code));
        return lookup(invoice);
    }

    private Lookup lookup(Invoice invoice) {
        List<ReturnRequest> requests = repository.findByInvoiceIdOrderByRequestIdDesc(invoice.getInvoiceId().intValue());
        ReturnRequest open = requests.stream().filter(ReturnRequestService::isOpen).findFirst().orElse(null);
        CustomerProfile customer = invoice.getCustomerId() == null ? null
                : customerProfileRepository.findById(invoice.getCustomerId()).orElse(null);
        String name = customer != null ? customer.getFullName() : invoice.getBuyerName();
        String phone = customer != null ? customer.getPhone() : invoice.getBuyerPhone();
        List<BankChoice> banks = invoice.getCustomerId() == null ? List.of()
                : bankAccountRepository.findActive(invoice.getCustomerId()).stream().filter(CustomerBankAccount::isVerified)
                .map(account -> new BankChoice(account.getBankAccountId(), account.getBankName(),
                        Masking.accountNumber(account.getAccountNumber()), account.getAccountHolder(),
                        Boolean.TRUE.equals(account.getIsDefault()))).toList();
        View openView = open == null ? null : requestService.view(open, invoice);
        if (invoice.isPos()) {
            PosReturnDtos.ReturnableInvoice pos = posReturnService.returnableOf(invoice);
            String reason = open != null ? "Hoá đơn đang có yêu cầu " + open.getRequestCode() + " (" + openView.statusLabel() + ")"
                    : pos.reason();
            return new Lookup(invoice.getInvoiceId(), invoice.getInvoiceCode(), true, invoice.getCustomerId(), name, phone,
                    pos.completedAt(), pos.deadline(), open == null && pos.returnable(), reason, pos.grandTotal(),
                    pos.alreadyReturned(), pos.lines().stream().map(line -> new Line(line.invoiceDetailId(), line.variantId(),
                            line.productName(), line.sku(), line.option(), line.sold(), line.returned(), line.returnable(), false,
                            giftLine(invoice, line.invoiceDetailId()), line.unitValue())).toList(),
                    banks, openView, pos.returns());
        }
        PosReturnDtos.OnlineReturnable online = onlineReturnService.returnable(invoice.getInvoiceId());
        String reason = open != null ? "Đơn đang có yêu cầu " + open.getRequestCode() + " (" + openView.statusLabel() + ")"
                : online.reason();
        return new Lookup(invoice.getInvoiceId(), invoice.getInvoiceCode(), false, invoice.getCustomerId(), name, phone,
                online.completedAt(), online.deadline(), open == null && online.returnable(), reason, online.grandTotal(),
                online.alreadyReturned(), online.lines().stream().map(line -> new Line(line.invoiceDetailId(), line.variantId(),
                        line.productName(), line.sku(), line.option(), line.sold(), line.returned(), line.returnable(),
                        line.custom(), line.gift(), line.unitValue())).toList(),
                banks, openView, online.returns());
    }

    private static boolean giftLine(Invoice invoice, Long detailId) {
        return invoice.getDetails().stream().anyMatch(detail -> detail.getInvoiceDetailId().equals(detailId) && detail.gift());
    }

    // ---------------------------------------------------------------- create

    public View create(AuthenticatedUser user, Create request) {
        StaffMember seller = staffAccessService.sellerOf(user);
        shiftService.requireOpenShift(seller.staffId(), "gửi yêu cầu đổi / trả");
        // the invoice row is locked: two requests for the same invoice wait for each other
        Invoice invoice = invoiceRepository.findForUpdate(request.getInvoiceId())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy hoá đơn #" + request.getInvoiceId()));
        Lookup lookup = lookup(invoice);
        if (!lookup.returnable()) {
            throw new ConflictException(lookup.reason());
        }

        // what comes back: each line within what is left, a unit kept in stock (variant), custom prints only when faulty
        Map<Long, Line> lines = new HashMap<>();
        lookup.lines().forEach(line -> lines.put(line.invoiceDetailId(), line));
        Map<Long, Integer> asked = new LinkedHashMap<>();
        Set<Long> defective = new HashSet<>();
        for (LineIn line : request.getLines()) {
            asked.merge(line.getInvoiceDetailId(), line.getQuantity(), Integer::sum);
            if (line.isDefective()) {
                defective.add(line.getInvoiceDetailId());
            }
        }
        BigDecimal estimate = BigDecimal.ZERO;
        List<ReturnRequest.Line> wanted = new ArrayList<>();
        for (Map.Entry<Long, Integer> entry : asked.entrySet()) {
            Line line = lines.get(entry.getKey());
            if (line == null) {
                throw new BadRequestException("Dòng #" + entry.getKey() + " không thuộc hoá đơn " + invoice.getInvoiceCode());
            }
            if (line.variantId() == null) {
                throw new ConflictException(line.productName() + ": dòng này không gắn mã hàng trong kho, không đổi / trả theo món");
            }
            if (entry.getValue() > line.returnable()) {
                throw new ConflictException(String.format("%s: chỉ còn trả được %d", line.productName(), line.returnable()));
            }
            if (line.custom() && !defective.contains(entry.getKey())) {
                throw new ConflictException(line.productName() + ": áo in riêng chỉ nhận trả khi lỗi (tick \"Hàng lỗi\")");
            }
            estimate = estimate.add(line.unitValue().multiply(BigDecimal.valueOf(entry.getValue())));
            wanted.add(new ReturnRequest.Line(entry.getKey().intValue(), entry.getValue(), defective.contains(entry.getKey())));
        }
        Map<Long, Integer> returned = posReturnService.returnedQuantities(invoice);
        posReturnService.requireGiftsBack(invoice, returned, asked);

        // exchange: counter invoices only (an online order comes back for its money)
        List<OrderItem> exchange = request.getExchangeItems() == null ? List.of() : request.getExchangeItems();
        if (!exchange.isEmpty() && !invoice.isPos()) {
            throw new BadRequestException("Đơn online trả tại quầy chỉ hoàn tiền, không đổi sang hàng khác");
        }
        Long customerId = invoice.getCustomerId();
        if (customerId == null) {
            if (request.getCustomerId() == null) {
                throw new BadRequestException("Hoá đơn cũ không có khách: chọn hoặc thêm khách hàng (tên + SĐT) trước khi gửi yêu cầu");
            }
            customerId = customerProfileRepository.findById(request.getCustomerId()).filter(profile -> profile.getDeletedAt() == null)
                    .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy khách hàng #" + request.getCustomerId()))
                    .getCustomerId();
        }

        // where money left over goes: cash from the drawer, or the customer's account (verified, or typed at the counter)
        String method = request.getRefundMethod().trim().toLowerCase(Locale.ROOT);
        if (!METHODS.contains(method)) {
            throw new BadRequestException("Hoàn tại quầy bằng tiền mặt (cash) hoặc chuyển khoản (bank_transfer)");
        }
        String bankName = null;
        String accountNumber = null;
        String accountHolder = null;
        Integer bankAccountId = null;
        if ("bank_transfer".equals(method)) {
            if (request.getBankAccountId() != null) {
                if (invoice.getCustomerId() == null) {
                    throw new BadRequestException("Hoá đơn không có khách, nhập tài khoản nhận tiền");
                }
                CustomerBankAccount account = bankAccountService.verifiedAccount(invoice.getCustomerId(), request.getBankAccountId());
                bankAccountId = account.getBankAccountId();
                bankName = account.getBankName();
                accountNumber = account.getAccountNumber();
                accountHolder = account.getAccountHolder();
            } else {
                bankName = trimmed(request.getRefundBankName());
                accountNumber = trimmed(request.getRefundAccountNumber()).replace(" ", "");
                accountHolder = trimmed(request.getRefundAccountHolder()).toUpperCase(Locale.ROOT);
                if (bankName.isEmpty() || accountHolder.isEmpty() || !accountNumber.matches("\\d{6,20}")) {
                    throw new BadRequestException("Nhập tên ngân hàng, số tài khoản (6–20 chữ số) và tên chủ tài khoản nhận tiền hoàn");
                }
            }
        }

        ReturnRequest saved = repository.saveAndFlush(ReturnRequest.builder()
                .invoiceId(invoice.getInvoiceId().intValue())
                .customerId(customerId.intValue())
                .channel(ReturnRequest.COUNTER)
                .createdByStaffId(seller.staffId())
                .status(ReturnRequest.PENDING)
                .reasonType(defective.isEmpty() ? ReturnRequest.OTHER : "defective")
                .reason(request.getReason().trim())
                .refundMethod(method)
                .bankAccountId(bankAccountId)
                .refundBankName(bankName)
                .refundAccountNumber(accountNumber)
                .refundAccountHolder(accountHolder)
                .exchangeItems(exchange.isEmpty() ? null : json(exchange))
                .createdAt(now())
                .lines(wanted)
                .build());
        notificationService.notifyStaff(NotificationType.INVOICE_STATUS,
                "Duyệt đổi / trả tại quầy " + saved.getRequestCode() + " (" + invoice.getInvoiceCode() + ")",
                seller.staffName() + " gửi yêu cầu " + (exchange.isEmpty() ? "trả hàng" : "đổi hàng") + " khoảng "
                        + MoneyFormat.vnd(estimate.setScale(0, RoundingMode.HALF_UP)) + ". Lý do: " + saved.getReason(),
                NotificationRefType.INVOICE, invoice.getInvoiceId());
        log.info("Counter return request {} for {} by staff {}", saved.getRequestCode(), invoice.getInvoiceCode(), seller.staffId());
        return requestService.view(saved, invoice);
    }

    // ---------------------------------------------------------------- list / cancel

    /** Counter requests: the seller's own, or all of them for the admin. status blank = all. */
    @Transactional(readOnly = true)
    public PageResponse<View> mine(AuthenticatedUser user, String status, int page, int size) {
        StaffMember seller = staffAccessService.sellerOf(user);
        return PageResponse.from(repository.search(status == null || status.isBlank() ? null : status.trim(), ReturnRequest.COUNTER,
                        seller.isAdmin() ? null : seller.staffId(), Paging.of(page, size, Sort.by(Sort.Direction.DESC, "requestId"))),
                row -> requestService.view(row, invoiceRepository.findById(row.getInvoiceId().longValue()).orElseThrow()));
    }

    /** The seller who sent it (or the admin) withdraws a request not completed yet. */
    public View cancel(AuthenticatedUser user, Integer requestId) {
        StaffMember seller = staffAccessService.sellerOf(user);
        ReturnRequest request = locked(requestId);
        if (!seller.isAdmin() && !Objects.equals(request.getCreatedByStaffId(), seller.staffId())) {
            throw new ForbiddenException("Chỉ người lập yêu cầu hoặc admin được huỷ");
        }
        ReturnRequestService.requireStatus(request, ReturnRequest.PENDING, ReturnRequest.APPROVED);
        request.setStatus(ReturnRequest.CANCELLED);
        ReturnRequest saved = repository.save(request);
        return requestService.view(saved, invoiceRepository.findById(saved.getInvoiceId().longValue()).orElseThrow());
    }

    // ---------------------------------------------------------------- complete

    /**
     * The approved request is carried out by a seller with an open shift: goods back to stock (defective ones
     * disposed), money out of that shift's drawer or a refund slip for the shop's transfer, exchange invoice.
     */
    public Completed complete(AuthenticatedUser user, Integer requestId, Complete body) {
        StaffMember seller = staffAccessService.sellerOf(user);
        Integer shiftId = shiftService.requireOpenShift(seller.staffId(), "hoàn tất đổi / trả").getShiftId();
        ReturnRequest request = locked(requestId);
        if (!ReturnRequest.COUNTER.equals(request.getChannel())) {
            throw new ConflictException("Yêu cầu online được xử lý ở màn nhận hàng trả của admin");
        }
        if (!ReturnRequest.APPROVED.equals(request.getStatus())) {
            throw new ConflictException(ReturnRequest.PENDING.equals(request.getStatus())
                    ? "Yêu cầu " + request.getRequestCode() + " chưa được admin duyệt"
                    : "Yêu cầu " + request.getRequestCode() + " đang ở trạng thái \"" + ReturnRequestService.COUNTER_STATUSES.get(request.getStatus()) + "\"");
        }
        Invoice invoice = invoiceRepository.findById(request.getInvoiceId().longValue()).orElseThrow();
        List<PosReturnDtos.ReturnLineRequest> lines = request.getLines().stream().map(line -> {
            PosReturnDtos.ReturnLineRequest item = new PosReturnDtos.ReturnLineRequest();
            item.setInvoiceDetailId(line.getInvoiceDetailId().longValue());
            item.setQuantity(line.getQuantity());
            item.setDefective(line.isDefective());
            return item;
        }).toList();

        PosReturnDtos.ReturnView returned;
        com.lovetee.checkout.dto.AdminInvoiceDetailResponse exchangeInvoice = null;
        if (invoice.isPos()) {
            PosReturnDtos.ReturnRequest order = new PosReturnDtos.ReturnRequest();
            order.setInvoiceId(invoice.getInvoiceId());
            order.setLines(new ArrayList<>(lines));
            order.setReason(request.getReason());
            order.setRefundMethod(request.getRefundMethod());
            order.setRefundBankName(request.getRefundBankName());
            order.setRefundAccountNumber(request.getRefundAccountNumber());
            order.setRefundAccountHolder(request.getRefundAccountHolder());
            order.setExchangeItems(new ArrayList<>(requestService.exchangeOrder(request)));
            order.setPayments(body == null || body.getPayments() == null ? new ArrayList<>() : body.getPayments());
            order.setConfirmReserved(body != null && body.isConfirmReserved());
            order.setDifferenceInCash(true);
            order.setCustomerId(request.getCustomerId() == null ? null : request.getCustomerId().longValue());
            PosReturnDtos.ReturnResult result = posReturnService.createReturn(user, order);
            returned = result.returned();
            exchangeInvoice = result.exchangeInvoice();
        } else {
            PosReturnDtos.OnlineReturnRequest order = new PosReturnDtos.OnlineReturnRequest();
            order.setLines(new ArrayList<>(lines));
            order.setReason(request.getReason());
            order.setRefundMethod(request.getRefundMethod());
            order.setShopFault(request.getLines().stream().anyMatch(ReturnRequest.Line::isDefective));
            order.setRefundShipping(false);
            OnlineReturnService.CounterOutcome outcome = onlineReturnService.createCounterReturn(user, seller.staffId(),
                    invoice.getInvoiceId(), order, new OnlineReturnService.CounterRefund(shiftId, request.getRefundMethod(),
                            request.getRefundBankName(), request.getRefundAccountNumber(), request.getRefundAccountHolder()));
            returned = outcome.returnable().returns().stream()
                    .filter(item -> item.returnId().equals(outcome.posReturn().getReturnId())).findFirst().orElseThrow();
        }

        request.setStatus(ReturnRequest.COMPLETED);
        request.setReturnId(returned.returnId());
        request.setCompletedByAccountId(user.accountId());
        request.setCompletedAt(now());
        ReturnRequest saved = repository.save(request);
        if (invoice.isPos()) {
            Integer accountId = saved.getCustomerId() == null ? null
                    : customerProfileRepository.findById(saved.getCustomerId().longValue()).map(CustomerProfile::getAccountId).orElse(null);
            notificationService.notify(accountId, NotificationType.INVOICE_STATUS,
                    "Đã hoàn tất đổi / trả hoá đơn " + invoice.getInvoiceCode(),
                    refundSentence(returned) + (exchangeInvoice == null ? "" : " Hoá đơn đổi: " + exchangeInvoice.getInvoice().getInvoiceCode() + "."),
                    NotificationRefType.INVOICE, invoice.getInvoiceId());
        }
        log.info("Counter return request {} completed by staff {} in shift {}: return {}", saved.getRequestCode(), seller.staffId(),
                shiftId, returned.returnCode());
        return new Completed(requestService.view(saved, invoice), returned, exchangeInvoice);
    }

    private static String refundSentence(PosReturnDtos.ReturnView returned) {
        if (returned.refundAmount() == null || returned.refundAmount().signum() <= 0) {
            return "Hàng trả đã được trừ vào hàng đổi.";
        }
        return "Hoàn " + MoneyFormat.vnd(returned.refundAmount())
                + ("cash".equals(returned.refundMethod()) ? " tiền mặt tại quầy." : " qua chuyển khoản (cửa hàng sẽ chuyển trong thời gian sớm nhất).");
    }

    // ---------------------------------------------------------------- helpers

    private ReturnRequest locked(Integer requestId) {
        ReturnRequest request = repository.findForUpdate(requestId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy yêu cầu đổi / trả #" + requestId));
        if (!ReturnRequest.COUNTER.equals(request.getChannel())) {
            throw new ResourceNotFoundException("Không tìm thấy yêu cầu đổi / trả #" + requestId);
        }
        return request;
    }

    private String json(List<OrderItem> items) {
        Map<Integer, Integer> merged = new LinkedHashMap<>();
        for (OrderItem item : items) {
            merged.merge(item.getVariantId(), item.getQuantity(), Integer::sum);
        }
        List<Map<String, Integer>> rows = merged.entrySet().stream()
                .map(entry -> Map.of("variantId", entry.getKey(), "quantity", entry.getValue())).toList();
        try {
            return objectMapper.writeValueAsString(rows);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String trimmed(String value) {
        return value == null ? "" : value.trim();
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
    }
}
