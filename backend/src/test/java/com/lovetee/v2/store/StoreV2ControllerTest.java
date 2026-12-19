package com.lovetee.v2.store;

import com.lovetee.checkout.dto.AdminInvoiceDetailResponse;
import com.lovetee.checkout.dto.AdminInvoiceSearchCriteria;
import com.lovetee.checkout.dto.InvoiceDetailResponse;
import com.lovetee.checkout.dto.InvoiceStatusUpdateRequest;
import com.lovetee.checkout.service.ShopInvoiceService;
import com.lovetee.common.exception.GlobalExceptionHandler;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.customer.service.CustomerManagementService;
import com.lovetee.inventory.dto.StockDtos.DocumentDetail;
import com.lovetee.inventory.dto.StockDtos.DocumentRequest;
import com.lovetee.inventory.dto.StockDtos.DocumentSummary;
import com.lovetee.inventory.dto.StockDtos.StockCounts;
import com.lovetee.inventory.dto.StockDtos.StockList;
import com.lovetee.inventory.dto.StockDtos.StockRow;
import com.lovetee.inventory.service.StockDocumentService;
import com.lovetee.inventory.service.StockQueryService;
import com.lovetee.pos.dto.PosDtos.OrderRequest;
import com.lovetee.pos.service.PosService;
import com.lovetee.security.AuthenticatedUser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Shape of API v2 for the store area: POS, invoices, customers, stock. */
class StoreV2ControllerTest {

    private static final AuthenticatedUser STAFF = new AuthenticatedUser(20, "pos1@lovetee.com", "staff", null);
    private static final AuthenticatedUser ADMIN = new AuthenticatedUser(1, "admin@lovetee.com", "admin", null);

    private final PosService posService = mock(PosService.class);
    private final ShopInvoiceService invoiceService = mock(ShopInvoiceService.class);
    private final CustomerManagementService customerService = mock(CustomerManagementService.class);
    private final StockQueryService stockService = mock(StockQueryService.class);
    private final StockDocumentService documentService = mock(StockDocumentService.class);
    private final SecurityUtils securityUtils = mock(SecurityUtils.class);
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        when(securityUtils.getCurrentUser()).thenReturn(STAFF);
        mvc = MockMvcBuilders.standaloneSetup(
                        new PosV2Controller(posService, mock(com.lovetee.voucher.service.VoucherService.class),
                                mock(com.lovetee.pos.service.PosTransferService.class), mock(com.lovetee.pos.service.PosReturnService.class), mock(com.lovetee.pos.service.PosShiftService.class), mock(com.lovetee.pos.service.PosShiftReportService.class),
                                java.util.Optional.empty(), securityUtils),
                        new StoreInvoiceV2Controller(invoiceService, securityUtils),
                        new StoreCustomerV2Controller(customerService, securityUtils),
                        new InventoryV2Controller(stockService, documentService, securityUtils))
                .setControllerAdvice(new GlobalExceptionHandler()).build();
    }

    @Test
    void posCheckoutCreatesTheInvoice() throws Exception {
        // the seller has no open shift yet: 204 (the counter shows the "Mở ca" form)
        mvc.perform(get("/api/v2/pos/shifts/current")).andExpect(status().isNoContent());

        InvoiceDetailResponse invoice = new InvoiceDetailResponse();
        invoice.setInvoiceId(55L);
        AdminInvoiceDetailResponse detail = new AdminInvoiceDetailResponse();
        detail.setInvoice(invoice);
        when(posService.checkout(eq(STAFF), any(OrderRequest.class))).thenReturn(detail);
        mvc.perform(post("/api/v2/pos/invoices").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"items\":[{\"variantId\":3,\"quantity\":1}],\"payments\":[{\"method\":\"cash\",\"amount\":50000}]}"))
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", "/api/v2/staff/invoices/55"))
                .andExpect(jsonPath("$.invoice.invoiceId").value(55));
        mvc.perform(post("/api/v2/pos/invoices").contentType(MediaType.APPLICATION_JSON).content("{\"items\":[]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.errors[0].field").value("cartNotEmpty"));
        mvc.perform(get("/api/v2/pos/variants/by-code/MK-WOOD")).andExpect(status().isOk());
        verify(posService).lookup(STAFF, "MK-WOOD");
    }

    @Test
    void invoiceFiltersSortAndStatus() throws Exception {
        when(invoiceService.search(any(), any(), anyInt(), anyInt(), any())).thenReturn(PageResponse.of(List.of(), 0, 20, 0));
        mvc.perform(get("/api/v2/staff/invoices").param("status", "pending").param("channel", "pos").param("sort", "grandTotal,asc"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.size").value(20));
        ArgumentCaptor<AdminInvoiceSearchCriteria> criteria = ArgumentCaptor.forClass(AdminInvoiceSearchCriteria.class);
        verify(invoiceService).search(eq(STAFF), criteria.capture(), eq(0), eq(20), eq("grandTotal,asc"));
        assertThat(criteria.getValue().getInvoiceStatus()).isEqualTo("pending");
        assertThat(criteria.getValue().getInvoiceChannel()).isEqualTo("pos");

        mvc.perform(get("/api/v2/staff/invoices").param("channel", "shopee"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors[0].field").value("channel"));
        mvc.perform(get("/api/v2/staff/invoices").param("sort", "buyerName"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors[0].field").value("sort"));

        mvc.perform(patch("/api/v2/staff/invoices/9").contentType(MediaType.APPLICATION_JSON)
                .content("{\"status\":\"cancelled\",\"note\":\"Khách đổi ý\"}")).andExpect(status().isOk());
        ArgumentCaptor<InvoiceStatusUpdateRequest> request = ArgumentCaptor.forClass(InvoiceStatusUpdateRequest.class);
        verify(invoiceService).changeStatus(eq(STAFF), eq(9L), request.capture());
        assertThat(request.getValue().getInvoiceStatus()).isEqualTo("cancelled");
        assertThat(request.getValue().getNote()).isEqualTo("Khách đổi ý");
        mvc.perform(put("/api/v2/staff/invoices/9/status")).andExpect(status().isNotFound());
    }

    @Test
    void onlyTheAdminLocksCustomers() throws Exception {
        mvc.perform(patch("/api/v2/staff/customers/4").contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"blocked\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        verify(customerService, never()).setStatus(any(), any());

        when(securityUtils.getCurrentUser()).thenReturn(ADMIN);
        mvc.perform(patch("/api/v2/staff/customers/4").contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"blocked\"}"))
                .andExpect(status().isOk());
        verify(customerService).setStatus(4L, "blocked");
        mvc.perform(patch("/api/v2/staff/customers/4").contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"deleted\"}"))
                .andExpect(status().isBadRequest());

        mvc.perform(get("/api/v2/staff/customers").param("type", "vip"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors[0].field").value("type"));
    }

    @Test
    void stockPageAndDocuments() throws Exception {
        StockRow row = new StockRow(3, 1L, "SP000001", "Móc khoá", "MK-WOOD", "Free", "Wood",
                BigDecimal.valueOf(50000), 30, 4, 26, null, true);
        when(stockService.list(eq(STAFF), any(), any(), any(), any(), anyInt(), anyInt()))
                .thenReturn(new StockList(PageResponse.of(List.of(row), 0, 10, 1),
                        new StockCounts(12, 2, 1)));
        mvc.perform(get("/api/v2/staff/inventory").param("filter", "all"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].sku").value("MK-WOOD"))
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].reserved").value(4))
                .andExpect(jsonPath("$.items[0].available").value(26))
                .andExpect(jsonPath("$.counts.low").value(2));
        verify(stockService).list(STAFF, null, null, null, null, 0, 10);
        mvc.perform(get("/api/v2/staff/inventory").param("filter", "empty"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors[0].field").value("filter"));
        when(stockService.movements(eq(STAFF), any(), any(), any(), any(), any(), any(), any(), anyInt(), anyInt()))
                .thenReturn(PageResponse.of(List.of(), 0, 10, 0));
        mvc.perform(get("/api/v2/staff/inventory/movements").param("type", "dispose")).andExpect(status().isOk());
        mvc.perform(get("/api/v2/staff/inventory/movements").param("type", "steal")).andExpect(status().isBadRequest());

        DocumentSummary summary = new DocumentSummary(15, "PN000015", "import", "Phiếu nhập hàng",
                "NCC", null, 1, 5, null, 20, "Lê Thu Ngân", null);
        when(documentService.create(eq(STAFF), any(DocumentRequest.class))).thenReturn(new DocumentDetail(summary, List.of()));
        mvc.perform(post("/api/v2/staff/inventory/documents").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"type\":\"import\",\"lines\":[{\"variantId\":3,\"quantity\":5}]}"))
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", "/api/v2/staff/inventory/documents/15"))
                .andExpect(jsonPath("$.document.documentCode").value("PN000015"));
    }
}
