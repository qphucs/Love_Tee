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
import com.lovetee.inventory.repository.StoreStockQuery;
import com.lovetee.product.entity.Product;
import com.lovetee.product.entity.ProductVariant;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.staff.StoreAccessService;
import com.lovetee.staff.StoreAccessService.StoreTeamMember;
import com.lovetee.store.Store;
import com.lovetee.store.StoreInventoryRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Receipts, stocktakes and disposals: quantities by type, reasons, discontinued SKUs, permissions. */
class StockDocumentServiceTest {

    private static final int STORE = 1;
    private static final AuthenticatedUser ADMIN = new AuthenticatedUser(1, "admin@lovetee.com", "admin", null);
    private static final AuthenticatedUser STAFF = new AuthenticatedUser(3, "pos1@lovetee.com", "staff", null);

    private InMemoryStock stock;
    private StockDocumentService service;
    private final StockDocumentRepository documentRepository = mock(StockDocumentRepository.class);
    private final StoreAccessService access = mock(StoreAccessService.class);
    private final Map<Long, ProductVariant> variants = new HashMap<>();

    @BeforeEach
    void setUp() {
        stock = new InMemoryStock().stock(STORE, 10, 5).stock(STORE, 11, 2);
        Store store = Store.builder().storeId(STORE).storeCode("ST-HN-01").storeName("LoveTee Flagship").isActive(true).build();
        when(access.storeFor(any(), any())).thenReturn(store);
        when(access.memberOf(ADMIN)).thenReturn(new StoreTeamMember(1, "admin", null, null, null));
        when(access.memberOf(STAFF)).thenReturn(new StoreTeamMember(3, "staff", 2, "Lê Thu Ngân", store));
        when(documentRepository.saveAndFlush(any(StockDocument.class))).thenAnswer(call -> {
            StockDocument document = call.getArgument(0);
            document.setDocumentId(41);
            document.setDocumentCode(switch (document.getDocumentType()) {
                case "import" -> "PN000041";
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
        when(history.findDocument(anyInt())).thenReturn(Optional.of(new DocumentSummary(41, "PN000041", "import", "Phiếu nhập kho",
                STORE, "ST-HN-01", "LoveTee Flagship", null, null, 1, 1, 1, null, InMemoryStock.NOW)));
        AccountDirectory directory = mock(AccountDirectory.class);
        when(directory.displayNames(any())).thenReturn(new HashMap<>());
        service = new StockDocumentService(stock.service, documentRepository, access, stock.variantRepository, history,
                mock(StoreStockQuery.class), mock(StoreInventoryRepository.class), directory,
                Clock.fixed(InMemoryStock.NOW.atZone(InMemoryStock.VN).toInstant(), InMemoryStock.VN));
    }

    @Test
    void aReceiptOfSeveralSkusAddsEveryQuantityWithTheDocumentOnEachLine() {
        service.create(ADMIN, request("import", "Hàng về đợt 2", line(10, 10), line(11, 3)));

        assertThat(stock.quantity(STORE, 10)).isEqualTo(15);
        assertThat(stock.quantity(STORE, 11)).isEqualTo(5);
        assertThat(stock.movements).hasSize(2).allSatisfy(movement -> {
            assertThat(movement.getType()).isEqualTo("import");
            assertThat(movement.getDocumentId()).isEqualTo(41);
            assertThat(movement.getReason()).startsWith("Nhập kho PN000041");
        });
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

        assertThat(stock.quantity(STORE, 10)).isEqualTo(4);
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
        assertThat(stock.quantity(STORE, 10)).isEqualTo(5);

        service.create(ADMIN, request("dispose", "Áo lỗi in", line(10, 2)));
        assertThat(stock.quantity(STORE, 10)).isEqualTo(3);
        assertThat(stock.movements).extracting(StockMovement::getType).containsExactly("dispose");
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
        return line;
    }
}
