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
import com.lovetee.inventory.repository.StoreStockQuery;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.product.repository.ProductVariantRepository;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.staff.StoreAccessService;
import com.lovetee.store.Store;
import com.lovetee.store.StoreInventoryRepository;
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
 * Stock documents: "Phiếu nhập kho" (quantity received > 0, supplier / note), "Phiếu kiểm kê" (quantity counted, reason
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
    private final StoreAccessService storeAccessService;
    private final ProductVariantRepository variantRepository;
    private final StockHistoryQuery historyQuery;
    private final StoreStockQuery stockQuery;
    private final StoreInventoryRepository inventoryRepository;
    private final AccountDirectory accountDirectory;
    private final Clock clock;

    public DocumentDetail create(AuthenticatedUser user, DocumentRequest request) {
        StockDocumentType type = StockDocumentType.fromCode(request.getType())
                .orElseThrow(() -> new BadRequestException("Loại phiếu không hợp lệ: " + request.getType()));
        if (type == StockDocumentType.DISPOSE && !storeAccessService.memberOf(user).isAdmin()) {
            throw new ForbiddenException("Chỉ quản trị viên được lập phiếu xuất huỷ");
        }
        Store store = storeAccessService.storeFor(user, request.getStoreId());
        if (!Boolean.TRUE.equals(store.getIsActive())) {
            throw new ConflictException("Cửa hàng/kho " + store.getStoreName() + " đang ngừng hoạt động, không lập phiếu được");
        }
        String note = trimToNull(request.getNote());
        String supplier = type == StockDocumentType.IMPORT ? trimToNull(request.getSupplierName()) : null;
        if (type != StockDocumentType.IMPORT && note == null) {
            throw new BadRequestException(type == StockDocumentType.ADJUST
                    ? "Vui lòng nhập lý do điều chỉnh" : "Vui lòng nhập lý do xuất huỷ");
        }
        checkLines(type, request.getLines());

        StockDocument document = documentRepository.saveAndFlush(StockDocument.builder()
                .documentType(type.getCode())
                .storeId(store.getStoreId())
                .supplierName(supplier)
                .note(note)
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
                case IMPORT -> inventoryService.change(store.getStoreId(), line.getVariantId(), line.getQuantity(),
                        type.getMovementType(), reason, null, document.getDocumentId(), user.accountId());
                case DISPOSE -> inventoryService.change(store.getStoreId(), line.getVariantId(), -line.getQuantity(),
                        type.getMovementType(), reason, null, document.getDocumentId(), user.accountId());
                case ADJUST -> {
                    int before = inventoryService.setQuantity(store.getStoreId(), line.getVariantId(), line.getQuantity(),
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
                    : "Số lượng thực tế bằng tồn hiện tại ở mọi dòng, không có gì để điều chỉnh");
        }
        log.info("Account {} wrote {} {} ({} line(s)) in store {}", user.accountId(), type.getLabel(),
                document.getDocumentCode(), changed, store.getStoreCode());
        inventoryRepository.flush();
        return detail(document.getDocumentId());
    }

    /** "Nhập hàng" of one SKU from the stock list: a one-line receipt (+ the shelf when it is given). */
    public StockRow importOne(AuthenticatedUser user, ImportRequest request) {
        DocumentRequest document = new DocumentRequest();
        document.setType(StockDocumentType.IMPORT.getCode());
        document.setStoreId(request.getStoreId());
        document.setNote(request.getReason());
        document.setLines(List.of(line(request.getVariantId(), request.getQuantity())));
        DocumentDetail created = create(user, document);
        if (request.getShelfLocation() != null) {
            inventoryService.updateShelf(created.document().storeId(), request.getVariantId(), request.getShelfLocation());
        }
        return row(created.document().storeId(), request.getVariantId());
    }

    /** "Điều chỉnh" of one SKU from the stock list: a one-line stocktake. */
    public StockRow adjustOne(AuthenticatedUser user, AdjustRequest request) {
        DocumentRequest document = new DocumentRequest();
        document.setType(StockDocumentType.ADJUST.getCode());
        document.setStoreId(request.getStoreId());
        document.setNote(request.getReason());
        document.setLines(List.of(line(request.getVariantId(), request.getActualQuantity())));
        DocumentDetail created = create(user, document);
        return row(created.document().storeId(), request.getVariantId());
    }

    @Transactional(readOnly = true)
    public PageResponse<DocumentSummary> list(AuthenticatedUser user, Integer storeId, String type, String keyword,
                                              LocalDate fromDate, LocalDate toDate, Integer actorId, int page, int size) {
        if (type != null && !type.isBlank() && StockDocumentType.fromCode(type).isEmpty()) {
            throw new BadRequestException("Loại phiếu không hợp lệ: " + type);
        }
        if (fromDate != null && toDate != null && toDate.isBefore(fromDate)) {
            throw new BadRequestException("Ngày kết thúc phải sau ngày bắt đầu");
        }
        DocumentCriteria criteria = new DocumentCriteria(storeAccessService.storeFilterFor(user, storeId), type, keyword,
                fromDate, toDate, actorId);
        int pageSize = Paging.size(size);
        int pageIndex = Paging.page(page);
        List<DocumentSummary> rows = historyQuery.searchDocuments(criteria, pageIndex * pageSize, pageSize);
        Map<Integer, String> names = accountDirectory.displayNames(rows.stream().map(DocumentSummary::createdByAccountId).toList());
        return PageResponse.of(rows.stream().map(row -> row.withCreatedByName(names.get(row.createdByAccountId()))).toList(),
                pageIndex, pageSize, historyQuery.countDocuments(criteria));
    }

    /** A document of another store answers 404 for staff (it is outside their scope). */
    @Transactional(readOnly = true)
    public DocumentDetail get(AuthenticatedUser user, Integer documentId) {
        Integer scope = storeAccessService.storeFilterFor(user, null);
        DocumentDetail detail = detail(documentId);
        if (scope != null && !scope.equals(detail.document().storeId())) {
            throw new ResourceNotFoundException("Không tìm thấy phiếu kho #" + documentId);
        }
        return detail;
    }

    // ---------------------------------------------------------------- helpers

    /** Distinct SKUs, quantities by type, and no discontinued SKU in a receipt or a stocktake. */
    private void checkLines(StockDocumentType type, List<DocumentLineRequest> lines) {
        Set<Integer> seen = new HashSet<>();
        for (DocumentLineRequest line : lines) {
            if (!seen.add(line.getVariantId())) {
                throw new BadRequestException("Một sản phẩm chỉ được có một dòng trong phiếu (#" + line.getVariantId() + ")");
            }
            if (type != StockDocumentType.ADJUST && line.getQuantity() < 1) {
                throw new BadRequestException(type == StockDocumentType.IMPORT
                        ? "Số lượng nhập phải lớn hơn 0" : "Số lượng xuất huỷ phải lớn hơn 0");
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
            if (!sellable && type != StockDocumentType.DISPOSE) {
                throw new ConflictException(variant.getSku() + " thuộc sản phẩm đang ngừng kinh doanh. Hãy kinh doanh lại "
                        + "sản phẩm/biến thể trước khi " + (type == StockDocumentType.IMPORT ? "nhập kho" : "kiểm kê"));
            }
        }
    }

    private DocumentDetail detail(Integer documentId) {
        DocumentSummary summary = historyQuery.findDocument(documentId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phiếu kho #" + documentId));
        String name = accountDirectory.displayNames(List.of(summary.createdByAccountId())).get(summary.createdByAccountId());
        return new DocumentDetail(summary.withCreatedByName(name), historyQuery.documentLines(documentId));
    }

    private StockRow row(Integer storeId, Integer variantId) {
        // the stock is read with plain SQL: write the pending JPA changes first
        inventoryRepository.flush();
        return stockQuery.findOne(storeId, variantId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy sản phẩm #" + variantId));
    }

    private static String reasonOf(StockDocumentType type, String code, String supplier, String note) {
        StringBuilder reason = new StringBuilder(switch (type) {
            case IMPORT -> "Nhập kho ";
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
