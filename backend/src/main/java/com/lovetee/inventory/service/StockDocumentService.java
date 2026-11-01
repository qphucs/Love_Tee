package com.lovetee.inventory.service;

import com.lovetee.account.service.AccountDirectory;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ForbiddenException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.Paging;
import com.lovetee.inventory.dto.StockDtos.*;
import com.lovetee.inventory.entity.StockDocument;
import com.lovetee.inventory.entity.StockDocumentType;
import com.lovetee.inventory.repository.StockDocumentRepository;
import com.lovetee.inventory.repository.StockHistoryQuery;
import com.lovetee.inventory.repository.StockHistoryQuery.DocumentCriteria;
import com.lovetee.inventory.repository.StockQuery;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.product.repository.ProductVariantRepository;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.inventory.repository.InventoryRepository;
import com.lovetee.staff.StaffAccessService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Stock documents: "Phiếu nhập hàng" (quantity received > 0 with its purchase price, supplier / note), "Phiếu xuất hàng"
 * (quantity issued > 0, at most the stock, reason required, admin only), "Phiếu kiểm kê" (quantity counted, reason
 * required) and "Phiếu xuất huỷ" (quantity thrown away > 0, at most the stock, reason required, admin only).
 * A document and all its lines (stock_movements with its document_id) are written in one transaction: a line that
 * fails cancels the whole document. Discontinued products cannot be received or counted (turn them on first).
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class StockDocumentService {

    private final InventoryService inventoryService;
    private final StockDocumentRepository documentRepository;
    private final StaffAccessService staffAccessService;
    private final ProductVariantRepository variantRepository;
    private final StockHistoryQuery historyQuery;
    private final StockQuery stockQuery;
    private final InventoryRepository inventoryRepository;
    private final AccountDirectory accountDirectory;
    private final Clock clock;

    public DocumentDetail create(AuthenticatedUser user, DocumentRequest request) {
        StockDocumentType type = StockDocumentType.fromCode(request.getType())
                .orElseThrow(() -> new BadRequestException("Loại phiếu không hợp lệ: " + request.getType()));
        if (type.takesOut() && !staffAccessService.memberOf(user).isAdmin()) {
            throw new ForbiddenException(type == StockDocumentType.DISPOSE
                    ? "Chỉ quản trị viên được lập phiếu xuất huỷ" : "Chỉ quản trị viên được lập phiếu xuất hàng");
        }
        staffAccessService.memberOf(user);
        String note = trimToNull(request.getNote());
        String supplier = type == StockDocumentType.IMPORT ? trimToNull(request.getSupplierName()) : null;
        if (type != StockDocumentType.IMPORT && note == null) {
            throw new BadRequestException(switch (type) {
                case ADJUST -> "Vui lòng nhập lý do điều chỉnh";
                case EXPORT -> "Vui lòng nhập lý do xuất hàng";
                default -> "Vui lòng nhập lý do xuất huỷ";
            });
        }
        checkLines(type, request.getLines());
        Integer declared = type == StockDocumentType.IMPORT ? request.getDeclaredQuantity() : null;
        refuseUnevenTotal(declared, request.getLines());

        StockDocument document = documentRepository.saveAndFlush(StockDocument.builder()
                .documentType(type.getCode())
                .supplierName(supplier)
                .note(note)
                .declaredQuantity(declared)
                .createdByAccountId(user.accountId())
                .createdAt(LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS))
                .build());
        String reason = reasonOf(type, document.getDocumentCode(), supplier, note);

        int changed = 0;
        int unchangedStock = 0;
        // lines in variant order: stock rows are always locked in the same order (no deadlock)
        List<DocumentLineRequest> lines = request.getLines().stream()
                .sorted(Comparator.comparing(DocumentLineRequest::getVariantId)).toList();
        for (DocumentLineRequest line : lines) {
            switch (type) {
                case IMPORT -> inventoryService.receive(line.getVariantId(), line.getQuantity(), line.getUnitCost(),
                        reason, document.getDocumentId(), user.accountId());
                case DISPOSE, EXPORT -> inventoryService.change(line.getVariantId(), -line.getQuantity(),
                        type.getMovementType(), reason, null, document.getDocumentId(), user.accountId());
                case ADJUST -> {
                    int before = inventoryService.setQuantity(line.getVariantId(), line.getQuantity(),
                            type.getMovementType(), reason, user.accountId(), document.getDocumentId(), false);
                    if (before == line.getQuantity()) {
                        unchangedStock = before;
                        continue;
                    }
                }
            }
            changed++;
        }
        if (changed == 0) {
            // only a stocktake can change nothing; the transaction (and the document) is rolled back
            throw new BadRequestException(lines.size() == 1
                    ? "Số lượng thực tế bằng tồn hiện tại (" + unchangedStock + "), không cần điều chỉnh"
                    : "Số lượng thực tế bằng tồn hiện tại ở tất cả các dòng, không có gì để điều chỉnh");
        }
        log.info("Account {} wrote {} {} ({} line(s))", user.accountId(), type.getLabel(), document.getDocumentCode(), changed);
        inventoryRepository.flush();
        return detail(document.getDocumentId());
    }

    /** "Nhập hàng" of one SKU from the stock list: a one-line receipt (+ the shelf when it is given). */
    public StockRow importOne(AuthenticatedUser user, ImportRequest request) {
        DocumentRequest document = new DocumentRequest();
        document.setType(StockDocumentType.IMPORT.getCode());
        document.setNote(request.getReason());
        DocumentLineRequest received = line(request.getVariantId(), request.getQuantity());
        received.setUnitCost(request.getUnitCost());
        document.setLines(List.of(received));
        DocumentDetail created = create(user, document);
        if (request.getShelfLocation() != null) {
            inventoryService.updateShelf(request.getVariantId(), request.getShelfLocation());
        }
        return row(request.getVariantId());
    }

    /** "Điều chỉnh" of one SKU from the stock list: a one-line stocktake. */
    public StockRow adjustOne(AuthenticatedUser user, AdjustRequest request) {
        DocumentRequest document = new DocumentRequest();
        document.setType(StockDocumentType.ADJUST.getCode());
        document.setNote(request.getReason());
        document.setLines(List.of(line(request.getVariantId(), request.getActualQuantity())));
        create(user, document);
        return row(request.getVariantId());
    }

    @Transactional(readOnly = true)
    public PageResponse<DocumentSummary> list(AuthenticatedUser user, String type, String keyword,
                                              LocalDate fromDate, LocalDate toDate, Integer actorId, int page, int size) {
        if (type != null && !type.isBlank() && !StockDocumentType.OUT.equals(type.trim())
                && StockDocumentType.fromCode(type).isEmpty()) {
            throw new BadRequestException("Loại phiếu không hợp lệ: " + type);
        }
        if (fromDate != null && toDate != null && toDate.isBefore(fromDate)) {
            throw new BadRequestException("Ngày kết thúc phải sau ngày bắt đầu");
        }
        staffAccessService.memberOf(user);
        DocumentCriteria criteria = new DocumentCriteria(type, keyword, fromDate, toDate, actorId);
        int pageSize = Paging.size(size);
        int pageIndex = Paging.page(page);
        List<DocumentSummary> rows = historyQuery.searchDocuments(criteria, pageIndex * pageSize, pageSize);
        Map<Integer, String> names = accountDirectory.displayNames(rows.stream().map(DocumentSummary::createdByAccountId).toList());
        return PageResponse.of(rows.stream().map(row -> row.withCreatedByName(names.get(row.createdByAccountId()))).toList(),
                pageIndex, pageSize, historyQuery.countDocuments(criteria));
    }

    @Transactional(readOnly = true)
    public DocumentDetail get(AuthenticatedUser user, Integer documentId) {
        staffAccessService.memberOf(user);
        return detail(documentId);
    }

    // ---------------------------------------------------------------- helpers

    /** The quantities of the variants must add up to exactly the declared total. */
    private static void refuseUnevenTotal(Integer declared, List<DocumentLineRequest> lines) {
        if (declared == null) {
            return;
        }
        int allocated = lines.stream().mapToInt(DocumentLineRequest::getQuantity).sum();
        if (allocated > declared) {
            throw new BadRequestException("Số lượng các biến thể (" + allocated + ") vượt tổng số lượng nhập (" + declared + ") "
                    + (allocated - declared) + " cái");
        }
        if (allocated < declared) {
            throw new BadRequestException("Số lượng các biến thể (" + allocated + ") chưa đủ tổng số lượng nhập (" + declared + "), còn thiếu "
                    + (declared - allocated) + " cái");
        }
    }

    /** Distinct SKUs, quantities by type, and no discontinued SKU in a receipt or a stocktake. */
    private void checkLines(StockDocumentType type, List<DocumentLineRequest> lines) {
        Set<Integer> seen = new HashSet<>();
        for (DocumentLineRequest line : lines) {
            if (!seen.add(line.getVariantId())) {
                throw new BadRequestException("Một sản phẩm chỉ được có một dòng trong phiếu (#" + line.getVariantId() + ")");
            }
            if (type != StockDocumentType.ADJUST && line.getQuantity() < 1) {
                throw new BadRequestException(switch (type) {
                    case IMPORT -> "Số lượng nhập phải lớn hơn 0";
                    case EXPORT -> "Số lượng xuất phải lớn hơn 0";
                    default -> "Số lượng xuất huỷ phải lớn hơn 0";
                });
            }
            // the purchase price makes the cost (giá vốn) the sale prices are checked against
            if (type == StockDocumentType.IMPORT && (line.getUnitCost() == null || line.getUnitCost().signum() <= 0)) {
                throw new BadRequestException("Vui lòng nhập giá nhập cho tất cả các dòng của phiếu nhập hàng");
            }
        }
        Map<Integer, ProductVariant> variants = variantRepository.findAllById(seen.stream().map(Integer::longValue).toList())
                .stream().collect(Collectors.toMap(variant -> variant.getVariantId().intValue(), Function.identity()));
        for (Integer id : seen) {
            ProductVariant variant = variants.get(id);
            if (variant == null) {
                throw new ResourceNotFoundException("Không tìm thấy sản phẩm #" + id);
            }
            boolean sellable = Boolean.TRUE.equals(variant.getIsActive()) && variant.getProduct() != null
                    && Boolean.TRUE.equals(variant.getProduct().getIsActive()) && variant.getProduct().getDeletedAt() == null;
            if (!sellable && !type.takesOut()) {
                throw new ConflictException(variant.getSku() + " thuộc sản phẩm đang ngừng kinh doanh. Hãy kinh doanh lại "
                        + "sản phẩm/biến thể trước khi " + (type == StockDocumentType.IMPORT ? "nhập hàng" : "kiểm kê"));
            }
        }
    }

    private DocumentDetail detail(Integer documentId) {
        DocumentSummary summary = historyQuery.findDocument(documentId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phiếu xuất nhập #" + documentId));
        String name = accountDirectory.displayNames(List.of(summary.createdByAccountId())).get(summary.createdByAccountId());
        return new DocumentDetail(summary.withCreatedByName(name), historyQuery.documentLines(documentId));
    }

    private StockRow row(Integer variantId) {
        // the stock is read with plain SQL: write the pending JPA changes first
        inventoryRepository.flush();
        return stockQuery.findOne(variantId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy sản phẩm #" + variantId));
    }

    private static String reasonOf(StockDocumentType type, String code, String supplier, String note) {
        StringBuilder reason = new StringBuilder(switch (type) {
            case IMPORT -> "Nhập hàng ";
            case EXPORT -> "Xuất hàng ";
            case ADJUST -> "Kiểm kê ";
            case DISPOSE -> "Xuất huỷ ";
        }).append(code);
        if (supplier != null) {
            reason.append(" · NCC: ").append(supplier);
        }
        if (note != null) {
            reason.append(" · ").append(note);
        }
        return reason.toString();
    }

    private static DocumentLineRequest line(Integer variantId, Integer quantity) {
        DocumentLineRequest line = new DocumentLineRequest();
        line.setVariantId(variantId);
        line.setQuantity(quantity);
        return line;
    }

    private static String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
