package com.lovetee.v2.shop;

import com.lovetee.shop.StoreSettingsService;
import com.lovetee.cart.dto.AddToCartRequest;
import com.lovetee.cart.dto.CartItemResponse;
import com.lovetee.cart.service.CartService;
import com.lovetee.category.CategoryService;
import com.lovetee.checkout.dto.InvoiceDetailResponse;
import com.lovetee.checkout.service.CheckoutService;
import com.lovetee.checkout.service.InvoiceService;
import com.lovetee.common.exception.GlobalExceptionHandler;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.couple.dto.response.CoupleInvitationsResponse;
import com.lovetee.couple.service.CoupleInvitationService;
import com.lovetee.couple.service.CoupleProfileService;
import com.lovetee.couple.service.CoupleService;
import com.lovetee.couple.service.MilestoneService;
import com.lovetee.product.dto.ProductSearchCriteria;
import com.lovetee.product.service.ProductService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.LocalDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Shape of API v2 for the shop: status codes, Location, paging without aliases, checked sort and filters. */
class ShopV2ControllerTest {

    private final ProductService productService = mock(ProductService.class);
    private final CartService cartService = mock(CartService.class);
    private final InvoiceService invoiceService = mock(InvoiceService.class);
    private final CoupleService coupleService = mock(CoupleService.class);
    private final CoupleProfileService coupleProfileService = mock(CoupleProfileService.class);
    private final CoupleInvitationService invitationService = mock(CoupleInvitationService.class);
    private final SecurityUtils securityUtils = mock(SecurityUtils.class);
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        when(securityUtils.getCurrentCustomerId()).thenReturn(7L);
        when(securityUtils.getCurrentAccountId()).thenReturn(70);
        mvc = MockMvcBuilders.standaloneSetup(
                        new CatalogV2Controller(productService, mock(CategoryService.class), mock(MilestoneService.class),
                                mock(StoreSettingsService.class)),
                        new CartV2Controller(cartService, mock(CheckoutService.class), securityUtils),
                        new MyInvoiceV2Controller(invoiceService, securityUtils, java.util.Optional.empty()),
                        new CoupleV2Controller(coupleService, coupleProfileService, invitationService,
                                mock(MilestoneService.class), securityUtils))
                .setControllerAdvice(new GlobalExceptionHandler()).build();
    }

    @Test
    void productsUseV2PagingAndSort() throws Exception {
        when(productService.searchProducts(any(), anyInt(), anyInt())).thenReturn(PageResponse.of(List.of(), 0, 12, 0));
        mvc.perform(get("/api/v2/products").param("sort", "price,desc").param("clothingSize", "M").param("size", "24"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items").isArray())
                .andExpect(jsonPath("$.totalItems").value(0))
                .andExpect(jsonPath("$.content").doesNotExist())
                .andExpect(jsonPath("$.totalElements").doesNotExist());
        ArgumentCaptor<ProductSearchCriteria> criteria = ArgumentCaptor.forClass(ProductSearchCriteria.class);
        verify(productService).searchProducts(criteria.capture(), eq(0), eq(24));
        assertThat(criteria.getValue().getSort()).isEqualTo("price_desc");
        assertThat(criteria.getValue().getSize()).isEqualTo("M");
        assertThat(criteria.getValue().getStatus()).isNull();

        mvc.perform(get("/api/v2/products").param("sort", "newest"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors[0].field").value("sort"));
        mvc.perform(get("/api/v2/products").param("size", "500"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors[0].field").value("size"));
    }

    @Test
    void cartLinesAreCreatedAndDeleted() throws Exception {
        CartItemResponse item = new CartItemResponse();
        item.setCartItemId(31L);
        item.setQuantity(2);
        when(cartService.addItem(eq(7L), any(AddToCartRequest.class))).thenReturn(item);
        mvc.perform(post("/api/v2/cart/items").contentType(MediaType.APPLICATION_JSON).content("{\"variantId\":5,\"quantity\":2}"))
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", "/api/v2/cart/items/31"))
                .andExpect(jsonPath("$.cartItemId").value(31))
                .andExpect(jsonPath("$.success").doesNotExist());
        mvc.perform(delete("/api/v2/cart/items/31")).andExpect(status().isNoContent());
        verify(cartService).deleteItem(7L, 31L);
        mvc.perform(delete("/api/v2/cart/items")).andExpect(status().isNoContent());
        verify(cartService).clearCart(7L);
        mvc.perform(put("/api/v2/cart/items/31")).andExpect(status().isMethodNotAllowed());
    }

    @Test
    void myInvoicesArePagedFilteredAndSorted() throws Exception {
        when(invoiceService.getMyInvoices(7L)).thenReturn(List.of(
                invoice(3L, "pending", 3), invoice(2L, "completed", 2), invoice(1L, "pending", 1)));
        mvc.perform(get("/api/v2/me/invoices").param("status", "pending").param("size", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].invoiceId").value(3))
                .andExpect(jsonPath("$.totalItems").value(2))
                .andExpect(jsonPath("$.totalPages").value(2));
        mvc.perform(get("/api/v2/me/invoices").param("sort", "createdAt,asc"))
                .andExpect(jsonPath("$.items[0].invoiceId").value(1));
        mvc.perform(get("/api/v2/me/invoices").param("status", "lost"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors[0].field").value("status"));
    }

    @Test
    void noCoupleIs204AndInvitationsAreAList() throws Exception {
        when(coupleService.getMyCouple(7)).thenReturn(null);
        mvc.perform(get("/api/v2/me/couple")).andExpect(status().isNoContent()).andExpect(content().string(""));
        when(invitationService.received(7)).thenReturn(new CoupleInvitationsResponse(List.of(), LocalDateTime.now()));
        mvc.perform(get("/api/v2/me/couple-invitations")).andExpect(status().isOk()).andExpect(jsonPath("$").isArray());
        mvc.perform(post("/api/v2/couples/4/actions/leave")).andExpect(status().isNoContent());
        verify(coupleService).leave(7, 4);
    }

    private static InvoiceDetailResponse invoice(long id, String status, int day) {
        InvoiceDetailResponse invoice = new InvoiceDetailResponse();
        invoice.setInvoiceId(id);
        invoice.setInvoiceStatus(status);
        invoice.setCreatedAt(LocalDateTime.of(2026, 10, day, 9, 0));
        return invoice;
    }
}
