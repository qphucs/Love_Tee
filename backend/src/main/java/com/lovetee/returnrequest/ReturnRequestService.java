package com.lovetee.returnrequest;

import com.lovetee.checkout.entity.Invoice;
import com.lovetee.checkout.entity.InvoiceDetail;
import com.lovetee.checkout.repository.InvoiceRepository;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.Paging;
import com.lovetee.custominquiry.service.InquiryImageStorage;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.notification.entity.NotificationRefType;
import com.lovetee.notification.entity.NotificationType;
import com.lovetee.notification.service.NotificationService;
import com.lovetee.pos.dto.PosReturnDtos.OnlineReturnable;
import com.lovetee.pos.dto.PosReturnDtos.OnlineReturnableLine;
import com.lovetee.pos.service.OnlineReturnService;
import com.lovetee.wallet.service.BankAccountService;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.*;

import static com.lovetee.returnrequest.ReturnRequestDtos.*;

/**
 * A customer asks to send back goods of a delivered online order (within the return window). The admin approves (the
 * customer then sends the goods) or rejects; the money moves only when the goods arrive and the admin records the
 * return (OnlineReturnService), which closes the open request.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class ReturnRequestService {

    static final int MAX_IMAGES = 5;
    private static final String FOLDER = "return-requests";
    private static final Map<String, String> REASONS = Map.of("defective", "Hàng lỗi / hỏng",
            "wrong_item", "Giao sai hàng", ReturnRequest.CHANGE_MIND, "Đổi ý / không vừa");
    private static final Map<String, String> STATUSES = Map.of(ReturnRequest.PENDING, "Chờ shop duyệt",
            ReturnRequest.APPROVED, "Đã duyệt – chờ shop nhận hàng", ReturnRequest.REJECTED, "Shop từ chối",
            ReturnRequest.COMPLETED, "Đã nhận hàng và hoàn tiền", ReturnRequest.CANCELLED, "Đã huỷ yêu cầu");
    static final Map<String, String> COUNTER_STATUSES = Map.of(ReturnRequest.PENDING, "Chờ admin duyệt",
            ReturnRequest.APPROVED, "Đã duyệt – chờ quầy hoàn tất", ReturnRequest.REJECTED, "Admin từ chối",
            ReturnRequest.COMPLETED, "Đã hoàn tất tại quầy", ReturnRequest.CANCELLED, "Đã huỷ yêu cầu");

    private final ReturnRequestRepository repository;
    private final InvoiceRepository invoiceRepository;
    private final OnlineReturnService onlineReturnService;
    private final BankAccountService bankAccountService;
    private final CustomerProfileRepository customerProfileRepository;
    private final InquiryImageStorage imageStorage;
    private final NotificationService notificationService;
    private final com.lovetee.pos.repository.PosReturnRepository posReturnRepository;
    private final com.lovetee.checkout.repository.InvoiceRefundRepository refundRepository;
    private final com.lovetee.staff.StaffProfileRepository staffProfileRepository;
    private final com.lovetee.account.service.AccountDirectory accountDirectory;
    private final com.lovetee.product.repository.ProductVariantRepository variantRepository;
    private final com.fasterxml.jackson.databind.ObjectMapper objectMapper;
    private final Clock clock;

    @Transactional(readOnly = true)
    public CustomerState state(Long customerId, Long invoiceId) {
        Invoice invoice = owned(customerId, invoiceId);
        OnlineReturnable returnable = onlineReturnService.returnable(invoiceId);
        List<ReturnRequest> requests = repository.findByInvoiceIdOrderByRequestIdDesc(invoiceId.intValue());
        View latest = requests.isEmpty() ? null : view(requests.get(0), invoice);
        String refused = refusal(returnable, requests);
        return new CustomerState(refused == null, refused, returnable.deadline(), returnable.lines().stream()
                .filter(line -> line.returnable() > 0 && line.variantId() != null)
                .map(line -> new Choice(line.invoiceDetailId(), line.productName(), line.option(), line.returnable(),
                        line.custom(), line.unitValue())).toList(), latest);
    }

    public View create(Long customerId, Long invoiceId, Create request, List<MultipartFile> images) {
        Invoice invoice = owned(customerId, invoiceId);
        invoiceRepository.findForUpdate(invoiceId); // two submissions of the same order wait for each other
        OnlineReturnable returnable = onlineReturnService.returnable(invoiceId);
        String refused = refusal(returnable, repository.findByInvoiceIdOrderByRequestIdDesc(invoiceId.intValue()));
        if (refused != null) {
            throw new ConflictException(refused);
        }
        String reasonType = request.getReasonType().trim();
        if (!REASONS.containsKey(reasonType)) {
            throw new BadRequestException("Lý do không hợp lệ");
        }
        boolean shopFault = !ReturnRequest.CHANGE_MIND.equals(reasonType);
        Map<Long, OnlineReturnableLine> lines = new HashMap<>();
        returnable.lines().forEach(line -> lines.put(line.invoiceDetailId(), line));
        Map<Long, Integer> asked = new LinkedHashMap<>();
        request.getLines().forEach(item -> asked.merge(item.getInvoiceDetailId(), item.getQuantity(), Integer::sum));
        List<ReturnRequest.Line> wanted = new ArrayList<>();
        asked.forEach((detailId, quantity) -> {
            OnlineReturnableLine line = lines.get(detailId);
            if (line == null || line.variantId() == null || quantity > line.returnable()) {
                throw new BadRequestException("Số lượng trả không hợp lệ");
            }
            if (line.custom() && !shopFault) {
                throw new BadRequestException(line.productName() + ": áo in riêng chỉ trả được khi lỗi do shop");
            }
            wanted.add(new ReturnRequest.Line(detailId.intValue(), quantity));
        });
        List<MultipartFile> files = images == null ? List.of() : images.stream().filter(file -> !file.isEmpty()).toList();
        if (shopFault && files.isEmpty()) {
            throw new BadRequestException("Vui lòng gửi ít nhất 1 ảnh chụp lỗi");
        }
        if (files.size() > MAX_IMAGES) {
            throw new BadRequestException("Tối đa " + MAX_IMAGES + " ảnh");
        }
        String method = request.getRefundMethod().trim();
        Integer bankAccountId = null;
        if ("bank_transfer".equals(method)) {
            if (request.getRefundBankAccountId() == null) {
                throw new BadRequestException("Chọn tài khoản ngân hàng đã xác minh");
            }
            bankAccountId = bankAccountService.verifiedAccount(customerId, request.getRefundBankAccountId()).getBankAccountId();
        } else if (!"wallet".equals(method)) {
            throw new BadRequestException("Nơi nhận tiền là wallet hoặc bank_transfer");
        }
        ReturnRequest created = ReturnRequest.builder()
                .invoiceId(invoiceId.intValue())
                .customerId(customerId.intValue())
                .status(ReturnRequest.PENDING)
                .reasonType(reasonType)
                .reason(request.getReason().trim())
                .refundMethod(method)
                .bankAccountId(bankAccountId)
                .createdAt(now())
                .lines(wanted)
                .build();
        for (int i = 0; i < files.size(); i++) {
            InquiryImageStorage.StoredImage stored = imageStorage.store(files.get(i), i + 1, FOLDER);
            created.getImages().add(new ReturnRequest.Image(stored.storageKey(), stored.contentType()));
        }
        ReturnRequest saved = repository.saveAndFlush(created);
        notificationService.notifyStaff(NotificationType.INVOICE_STATUS, "Yêu cầu trả hàng đơn " + invoice.getInvoiceCode(),
                "Khách " + invoice.getReceiverName() + " muốn trả hàng: " + REASONS.get(reasonType) + ".",
                NotificationRefType.INVOICE, invoice.getInvoiceId());
        return view(saved, invoice);
    }

    /** The customer gives up a request the shop has not received goods for. */
    public View cancel(Long customerId, Integer requestId) {
        ReturnRequest request = find(requestId);
        Invoice invoice = owned(customerId, request.getInvoiceId().longValue());
        if (ReturnRequest.COUNTER.equals(request.getChannel())) {
            throw new ConflictException("Yêu cầu lập tại cửa hàng: liên hệ cửa hàng để huỷ");
        }
        requireStatus(request, ReturnRequest.PENDING, ReturnRequest.APPROVED);
        request.setStatus(ReturnRequest.CANCELLED);
        return view(repository.save(request), invoice);
    }

    @Transactional(readOnly = true)
    public PageResponse<View> search(String status, int page, int size) {
        return search(status, null, page, size);
    }

    /** Admin list; channel online | counter, blank = both. */
    @Transactional(readOnly = true)
    public PageResponse<View> search(String status, String channel, int page, int size) {
        Page<ReturnRequest> rows = repository.search(status == null || status.isBlank() ? null : status,
                channel == null || channel.isBlank() ? null : channel.trim(), null,
                Paging.of(page, size, Sort.by(Sort.Direction.DESC, "requestId")));
        return PageResponse.from(rows, row -> view(row, invoiceRepository.findById(row.getInvoiceId().longValue()).orElseThrow()));
    }

    public View approve(Integer adminAccountId, Integer requestId) {
        return decide(adminAccountId, requestId, ReturnRequest.APPROVED, null);
    }

    public View reject(Integer adminAccountId, Integer requestId, String reason) {
        return decide(adminAccountId, requestId, ReturnRequest.REJECTED, reason.trim());
    }

    /** A photo of a request; customerId null = the admin. */
    @Transactional(readOnly = true)
    public ImageFile image(Long customerId, Integer requestId, int index) {
        ReturnRequest request = find(requestId);
        boolean foreign = customerId != null && request.getCustomerId().longValue() != customerId;
        if (foreign || index < 0 || index >= request.getImages().size()) {
            throw new ResourceNotFoundException("Không tìm thấy ảnh");
        }
        ReturnRequest.Image image = request.getImages().get(index);
        return new ImageFile(imageStorage.open(image.getStorageKey()), image.getContentType());
    }

    public record ImageFile(Resource resource, String contentType) {
    }

    // ---------------------------------------------------------------- helpers

    private View decide(Integer adminAccountId, Integer requestId, String status, String rejectReason) {
        // locked: two admins deciding at once, or a decision racing the staff member's cancel, never both apply
        ReturnRequest request = repository.findForUpdate(requestId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy yêu cầu trả hàng #" + requestId));
        requireStatus(request, ReturnRequest.PENDING);
        request.setStatus(status);
        request.setRejectReason(rejectReason);
        request.setProcessedByAccountId(adminAccountId);
        request.setProcessedAt(now());
        ReturnRequest saved = repository.save(request);
        Invoice invoice = invoiceRepository.findById(request.getInvoiceId().longValue()).orElseThrow();
        Integer accountId = request.getCustomerId() == null ? null
                : customerProfileRepository.findById(request.getCustomerId().longValue()).map(CustomerProfile::getAccountId).orElse(null);
        boolean approved = ReturnRequest.APPROVED.equals(status);
        if (ReturnRequest.COUNTER.equals(request.getChannel())) {
            Integer staffAccountId = request.getCreatedByStaffId() == null ? null
                    : staffProfileRepository.findById(request.getCreatedByStaffId())
                            .map(profile -> profile.getAccount() == null ? null : profile.getAccount().getAccountId()).orElse(null);
            notificationService.notify(staffAccountId, NotificationType.INVOICE_STATUS,
                    (approved ? "Đã duyệt đổi / trả " : "Không duyệt đổi / trả ") + request.getRequestCode() + " (" + invoice.getInvoiceCode() + ")",
                    approved ? "Mở màn Đổi / trả ở quầy, bấm Hoàn tất để nhập lại hàng và hoàn tiền / lập hoá đơn đổi cho khách."
                            : "Lý do: " + rejectReason,
                    NotificationRefType.INVOICE, invoice.getInvoiceId());
            notificationService.notify(accountId, NotificationType.INVOICE_STATUS,
                    (approved ? "Cửa hàng đồng ý đổi / trả hoá đơn " : "Cửa hàng không nhận đổi / trả hoá đơn ") + invoice.getInvoiceCode(),
                    approved ? "Nhân viên quầy sẽ hoàn tất đổi / trả cho bạn." : rejectReason,
                    NotificationRefType.INVOICE, invoice.getInvoiceId());
            return view(saved, invoice);
        }
        notificationService.notify(accountId, NotificationType.INVOICE_STATUS,
                (approved ? "Shop đồng ý nhận trả đơn " : "Shop từ chối trả hàng đơn ") + invoice.getInvoiceCode(),
                approved ? "Bạn gửi hàng về shop. Tiền được hoàn sau khi shop nhận và kiểm tra hàng." : rejectReason,
                NotificationRefType.INVOICE, invoice.getInvoiceId());
        return view(saved, invoice);
    }

    ReturnRequest find(Integer requestId) {
        return repository.findById(requestId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy yêu cầu trả hàng #" + requestId));
    }

    private Invoice owned(Long customerId, Long invoiceId) {
        return invoiceRepository.findById(invoiceId)
                .filter(invoice -> Objects.equals(invoice.getCustomerId(), customerId))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn hàng"));
    }

    static boolean isOpen(ReturnRequest request) {
        return ReturnRequest.PENDING.equals(request.getStatus()) || ReturnRequest.APPROVED.equals(request.getStatus());
    }

    static void requireStatus(ReturnRequest request, String... allowed) {
        if (!Arrays.asList(allowed).contains(request.getStatus())) {
            Map<String, String> labels = ReturnRequest.COUNTER.equals(request.getChannel()) ? COUNTER_STATUSES : STATUSES;
            throw new ConflictException("Yêu cầu " + request.getRequestCode() + " đang ở trạng thái \""
                    + labels.get(request.getStatus()) + "\"");
        }
    }

    private static String refusal(OnlineReturnable returnable, List<ReturnRequest> requests) {
        if (requests.stream().anyMatch(request -> ReturnRequest.PENDING.equals(request.getStatus())
                || ReturnRequest.APPROVED.equals(request.getStatus()))) {
            return "Đơn này đang có một yêu cầu trả hàng";
        }
        return returnable.returnable() ? null : returnable.reason();
    }

    View view(ReturnRequest request, Invoice invoice) {
        Map<Long, InvoiceDetail> details = new HashMap<>();
        invoice.getDetails().forEach(detail -> details.put(detail.getInvoiceDetailId(), detail));
        List<ViewLine> lines = request.getLines().stream().map(line -> {
            InvoiceDetail detail = details.get(line.getInvoiceDetailId().longValue());
            return new ViewLine(line.getInvoiceDetailId().longValue(), detail.getProductNameSnapshot(),
                    detail.getOptionSnapshot(), line.getQuantity(), line.isDefective());
        }).toList();
        String createdBy = request.getCreatedByStaffId() == null ? null
                : staffProfileRepository.findById(request.getCreatedByStaffId()).map(profile -> profile.getFullName()).orElse(null);
        Map<Integer, String> accounts = accountDirectory.displayNames(java.util.stream.Stream.of(
                request.getProcessedByAccountId(), request.getCompletedByAccountId()).filter(Objects::nonNull).toList());
        boolean counter = ReturnRequest.COUNTER.equals(request.getChannel());
        String customerName = invoice.getReceiverName() != null && !invoice.isPos() ? invoice.getReceiverName() : invoice.getBuyerName();
        String customerPhone = invoice.getReceiverPhone() != null && !invoice.isPos() ? invoice.getReceiverPhone() : invoice.getBuyerPhone();
        if (request.getCustomerId() != null && (customerName == null || customerPhone == null || customerName.equals("Khách lẻ"))) {
            CustomerProfile profile = customerProfileRepository.findById(request.getCustomerId().longValue()).orElse(null);
            if (profile != null) {
                customerName = profile.getFullName();
                customerPhone = profile.getPhone();
            }
        }
        ReturnRequestDtos.RefundInfo refund = refundOf(request);
        String statusLabel = refund != null && com.lovetee.checkout.entity.InvoiceRefund.PENDING.equals(refund.status())
                ? "Đã nhận hàng, chờ chuyển khoản hoàn tiền" : STATUSES.get(request.getStatus());
        if (counter) {
            statusLabel = COUNTER_STATUSES.getOrDefault(request.getStatus(), statusLabel);
            if (refund != null && com.lovetee.checkout.entity.InvoiceRefund.PENDING.equals(refund.status())) {
                statusLabel = "Đã hoàn tất, chờ chuyển khoản hoàn tiền";
            }
        }
        return new View(request.getRequestId(), request.getRequestCode(), invoice.getInvoiceId(), invoice.getInvoiceCode(),
                customerName, customerPhone, request.getStatus(), statusLabel,
                request.getReasonType(), REASONS.getOrDefault(request.getReasonType(), "Lý do khác"), request.getReason(),
                request.getRefundMethod(), request.getBankAccountId(), request.getRejectReason(), request.getCreatedAt(), lines,
                request.getImages().size(), refund, request.getChannel(), createdBy, request.getRefundBankName(),
                request.getRefundAccountNumber(), request.getRefundAccountHolder(), exchangeItems(request),
                request.getProcessedByAccountId() == null ? null : accounts.get(request.getProcessedByAccountId()),
                request.getCompletedByAccountId() == null ? null : accounts.get(request.getCompletedByAccountId()),
                request.getCompletedAt(), invoice.isPos());
    }

    /** The exchange goods stored on a counter request ([{variantId, quantity}]) with today's price. */
    List<ExchangeView> exchangeItems(ReturnRequest request) {
        List<com.lovetee.pos.dto.PosDtos.OrderItem> items = exchangeOrder(request);
        List<ExchangeView> views = new ArrayList<>();
        for (com.lovetee.pos.dto.PosDtos.OrderItem item : items) {
            var variant = variantRepository.findById(item.getVariantId().longValue()).orElse(null);
            views.add(new ExchangeView(item.getVariantId(), variant == null ? null : variant.getSku(),
                    variant == null || variant.getProduct() == null ? "Mã hàng #" + item.getVariantId() : variant.getProduct().getProductName(),
                    variant == null ? null : "Size: " + variant.getSize() + " | Màu: " + variant.getColor(), item.getQuantity(),
                    variant == null ? null : variant.getEffectivePrice()));
        }
        return views;
    }

    List<com.lovetee.pos.dto.PosDtos.OrderItem> exchangeOrder(ReturnRequest request) {
        if (request.getExchangeItems() == null || request.getExchangeItems().isBlank()) {
            return List.of();
        }
        try {
            return List.of(objectMapper.readValue(request.getExchangeItems(), com.lovetee.pos.dto.PosDtos.OrderItem[].class));
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
            throw new IllegalStateException("Hàng đổi của yêu cầu " + request.getRequestCode() + " không đọc được", e);
        }
    }

    private ReturnRequestDtos.RefundInfo refundOf(ReturnRequest request) {
        if (request.getReturnId() == null) {
            return null;
        }
        return posReturnRepository.findById(request.getReturnId())
                .map(com.lovetee.pos.entity.PosReturn::getRefundId)
                .flatMap(refundRepository::findById)
                .map(slip -> new ReturnRequestDtos.RefundInfo(slip.getRefundId(), slip.getRefundCode(), slip.getAmount(),
                        slip.getMethod(), slip.getStatus(),
                        com.lovetee.checkout.entity.InvoiceRefund.PENDING.equals(slip.getStatus()) ? "Chờ shop chuyển khoản" : "Đã hoàn"))
                .orElse(null);
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
    }
}
