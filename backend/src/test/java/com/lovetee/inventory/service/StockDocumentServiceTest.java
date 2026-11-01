package com.lovetee.inventory.service;

import com.lovetee.account.service.AccountDirectory;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ForbiddenException;
import com.lovetee.inventory.dto.StockDtos.DocumentLineRequest;
import com.lovetee.inventory.dto.StockDtos.DocumentRequest;
import com.lovetee.inventory.dto.StockDtos.DocumentSummary;
import com.lovetee.inventory.entity.StockDocument;
import com.lovetee.inventory.entity.StockMovement;
import com.lovetee.inventory.repository.StockDocumentRepository;
import com.lovetee.inventory.repository.StockHistoryQuery;
import com.lovetee.inventory.repository.StockQuery;
import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.inventory.repository.InventoryRepository;
import com.lovetee.staff.StaffAccessService;
import com.lovetee.staff.StaffAccessService.StaffMember;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Receipts, issues, stocktakes and disposals: quantities by type, reasons, discontinued SKUs, permissions. */
class StockDocumentServiceTest {

    private static final AuthenticatedUser ADMIN = new AuthenticatedUser(1, "admin@lovetee.com", "admin", null);
    private static final AuthenticatedUser STAFF = new AuthenticatedUser(3, "pos1@lovetee.com", "staff", null);

    private InMemoryStock stock;
    private StockDocumentService service;
    private final StockDocumentRepository documentRepository = mock(StockDocumentRepository.class);
    private final StaffAccessService access = mock(StaffAccessService.class);
    private final Map<Long, ProductVariant> variants = new HashMap<>();

    @BeforeEach
    void setUp() {
        stock = new InMemoryStock().stock(10, 5).stock(11, 2);
        when(access.memberOf(ADMIN)).thenReturn(new StaffMember(1, "admin", 1, "Quản trị viên"));
        when(access.memberOf(STAFF)).thenReturn(new StaffMember(3, "staff", 2, "Lê Thu Ngân"));
        when(documentRepository.saveAndFlush(any(StockDocument.class))).thenAnswer(call -> {
            StockDocument document = call.getArgument(0);
            document.setDocumentId(41);
            document.setDocumentCode(switch (document.getDocumentType()) {
                case "import" -> "PN000041";
                case "export" -> "PX000041";
                case "adjust" -> "PK000041";
                default -> "PH000041";
            });
            return document;
        });
        variant(10, true);
        variant(11, true);
        when(stock.variantRepository.findAllById(anyIterable())).thenAnswer(call -> {
            List<ProductVariant> found = new ArrayList<>();
            ((Iterable<Long>) call.getArgument(0)).forEach(id -> Optional.ofNullable(variants.get(id)).ifPresent(found::add));
            return found;
        });
        StockHistoryQuery history = mock(StockHistoryQuery.class);
        when(history.findDocument(anyInt())).thenReturn(Optional.of(new DocumentSummary(41, "PN000041", "import", "Phiếu nhập hàng",
                null, null, 1, 1, null, 1, null, InMemoryStock.NOW)));
        AccountDirectory directory = mock(AccountDirectory.class);
        when(directory.displayNames(any())).thenReturn(new HashMap<>());
        service = new StockDocumentService(stock.service, documentRepository, access, stock.variantRepository, history,
                mock(StockQuery.class), mock(InventoryRepository.class), directory,
                Clock.fixed(InMemoryStock.NOW.atZone(InMemoryStock.VN).toInstant(), InMemoryStock.VN));
    }

    @Test
    void aReceiptOfSeveralSkusAddsEveryQuantityWithTheDocumentOnEachLine() {
        service.create(ADMIN, request("import", "Hàng về đợt 2", line(10, 10), line(11, 3)));

        assertThat(stock.quantity(10)).isEqualTo(15);
        assertThat(stock.quantity(11)).isEqualTo(5);
        assertThat(stock.movements).hasSize(2).allSatisfy(movement -> {
            assertThat(movement.getType()).isEqualTo("import");
            assertThat(movement.getDocumentId()).isEqualTo(41);
            assertThat(movement.getReason()).startsWith("Nhập hàng PN000041");
        });
    }

    @Test
    void theVariantsMustAddUpToExactlyTheDeclaredTotal() {
        DocumentRequest over = request("import", null, line(10, 15), line(11, 6));
        over.setDeclaredQuantity(20);
        assertThatThrownBy(() -> service.create(ADMIN, over)).isInstanceOf(BadRequestException.class)
                .hasMessage("Số lượng các biến thể (21) vượt tổng số lượng nhập (20) 1 cái");
        assertThat(stock.movements).isEmpty();

        DocumentRequest under = request("import", null, line(10, 3));
        under.setDeclaredQuantity(20);
        assertThatThrownBy(() -> service.create(ADMIN, under)).isInstanceOf(BadRequestException.class)
                .hasMessage("Số lượng các biến thể (3) chưa đủ tổng số lượng nhập (20), còn thiếu 17 cái");
        assertThat(stock.movements).isEmpty();

        DocumentRequest exact = request("import", null, line(10, 15), line(11, 5));
        exact.setDeclaredQuantity(20);
        service.create(ADMIN, exact);
        assertThat(stock.quantity(10)).isEqualTo(20);
        assertThat(stock.quantity(11)).isEqualTo(7);
        verify(documentRepository).saveAndFlush(argThat(document -> document.getDeclaredQuantity() == 20));
    }

    @Test
    void aReceiptNeedsPositiveQuantities() {
        assertThatThrownBy(() -> service.create(ADMIN, request("import", null, line(10, 0))))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("lớn hơn 0");
        assertThat(stock.movements).isEmpty();
    }

    @Test
    void aStocktakeWritesOnlyTheDifferencesAndNeedsAReason() {
        assertThatThrownBy(() -> service.create(ADMIN, request("adjust", " ", line(10, 4))))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("lý do");

        service.create(ADMIN, request("adjust", "Kiểm kê cuối tháng", line(10, 4), line(11, 2)));

        assertThat(stock.quantity(10)).isEqualTo(4);
        assertThat(stock.movements).singleElement().satisfies(movement -> {
            assertThat(movement.getChangeQty()).isEqualTo(-1);
            assertThat(movement.getType()).isEqualTo("adjust");
        });
    }

    @Test
    void aStocktakeThatChangesNothingIsRefused() {
        assertThatThrownBy(() -> service.create(ADMIN, request("adjust", "Kiểm kê", line(10, 5))))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("bằng tồn hiện tại (5)");
    }

    @Test
    void aDisposalCannotExceedTheStock() {
        assertThatThrownBy(() -> service.create(ADMIN, request("dispose", "Áo lỗi in", line(10, 6))))
                .isInstanceOf(ConflictException.class).hasMessageContaining("còn 5, cần 6");
        assertThat(stock.quantity(10)).isEqualTo(5);

        service.create(ADMIN, request("dispose", "Áo lỗi in", line(10, 2)));
        assertThat(stock.quantity(10)).isEqualTo(3);
        assertThat(stock.movements).extracting(StockMovement::getType).containsExactly("dispose");
    }

    @Test
    void anIssueTakesTheQuantityOutAndNeedsAReason() {
        assertThatThrownBy(() -> service.create(ADMIN, request("export", " ", line(10, 1))))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("lý do xuất hàng");
        assertThat(stock.movements).isEmpty();

        service.create(ADMIN, request("export", "Trả hàng nhà cung cấp", line(10, 2), line(11, 1)));

        assertThat(stock.quantity(10)).isEqualTo(3);
        assertThat(stock.quantity(11)).isEqualTo(1);
        assertThat(stock.movements).hasSize(2).allSatisfy(movement -> {
            assertThat(movement.getType()).isEqualTo("export");
            assertThat(movement.getChangeQty()).isNegative();
            assertThat(movement.getDocumentId()).isEqualTo(41);
            assertThat(movement.getReason()).startsWith("Xuất hàng PX000041").contains("Trả hàng nhà cung cấp");
        });
    }

    @Test
    void anIssueCannotExceedTheStockAndWritesNothing() {
        assertThatThrownBy(() -> service.create(ADMIN, request("export", "Tặng khách", line(11, 1), line(10, 6))))
                .isInstanceOf(ConflictException.class).hasMessageContaining("còn 5, cần 6");
        assertThat(stock.quantity(10)).isEqualTo(5);
    }

    @Test
    void anIssueNeedsPositiveQuantities() {
        assertThatThrownBy(() -> service.create(ADMIN, request("export", "Dùng nội bộ", line(10, 0))))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("Số lượng xuất phải lớn hơn 0");
    }

    @Test
    void staffCannotIssue() {
        assertThatThrownBy(() -> service.create(STAFF, request("export", "Tặng khách", line(10, 1))))
                .isInstanceOf(ForbiddenException.class).hasMessageContaining("xuất hàng");
        assertThat(stock.movements).isEmpty();
    }

    @Test
    void stockOfADiscontinuedSkuCanStillBeIssued() {
        variant(11, false);
        service.create(ADMIN, request("export", "Trả hàng nhà cung cấp", line(11, 2)));
        assertThat(stock.quantity(11)).isZero();
    }

    @Test
    void theDocumentListAcceptsTheOutGroup() {
        // "out" = every issue (export + dispose): a known type of the list, not a 400
        service.list(ADMIN, "out", null, null, null, null, 0, 10);
    }

    @Test
    void anUnknownDocumentTypeIsRefusedInTheList() {
        assertThatThrownBy(() -> service.list(ADMIN, "sell", null, null, null, null, 0, 10))
                .isInstanceOf(BadRequestException.class);
    }

    @Test
    void staffCannotDispose() {
        assertThatThrownBy(() -> service.create(STAFF, request("dispose", "Hỏng", line(10, 1))))
                .isInstanceOf(ForbiddenException.class);
        assertThat(stock.movements).isEmpty();
    }

    @Test
    void aDiscontinuedSkuCannotBeReceived() {
        variant(11, false);
        assertThatThrownBy(() -> service.create(ADMIN, request("import", null, line(11, 5))))
                .isInstanceOf(ConflictException.class).hasMessageContaining("ngừng kinh doanh");
        assertThat(stock.movements).isEmpty();
    }

    @Test
    void aSkuAppearsOnceInADocument() {
        assertThatThrownBy(() -> service.create(ADMIN, request("import", null, line(10, 1), line(10, 2))))
                .isInstanceOf(BadRequestException.class);
    }

    private void variant(long id, boolean active) {
        variants.put(id, ProductVariant.builder().variantId(id).sku("SKU-" + id).size("M").color("Trắng").isActive(active)
                .product(Product.builder().productName("Áo #" + id).build()).build());
    }

    private static DocumentRequest request(String type, String note, DocumentLineRequest... lines) {
        DocumentRequest request = new DocumentRequest();
        request.setType(type);
        request.setNote(note);
        request.setLines(List.of(lines));
        return request;
    }

    private static DocumentLineRequest line(int variantId, int quantity) {
        DocumentLineRequest line = new DocumentLineRequest();
        line.setVariantId(variantId);
        line.setQuantity(quantity);
        line.setUnitCost(java.math.BigDecimal.valueOf(100_000)); // purchase price, used by receipts only
        return line;
    }

    @Test
    void aReceiptNeedsThePurchasePriceOfEveryLine() {
        DocumentLineRequest noPrice = line(10, 5);
        noPrice.setUnitCost(null);
        assertThatThrownBy(() -> service.create(ADMIN, request("import", null, noPrice)))
                .isInstanceOf(com.lovetee.common.exception.BadRequestException.class)
                .hasMessageContaining("giá nhập");
    }
}
