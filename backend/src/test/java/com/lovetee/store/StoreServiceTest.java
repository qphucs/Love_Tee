package com.lovetee.store;

import com.lovetee.common.exception.ConflictException;
import com.lovetee.store.dto.StoreDtos.StoreRequest;
import com.lovetee.store.dto.StoreDtos.StoreResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.namedparam.SqlParameterSource;

import java.sql.ResultSet;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Exactly one active warehouse; a store with staff or an open shift stays on; generated code CH + id. */
class StoreServiceTest {

    private final StoreRepository repository = mock(StoreRepository.class);
    private final NamedParameterJdbcTemplate jdbc = mock(NamedParameterJdbcTemplate.class);
    private final StoreService service = new StoreService(repository, jdbc);
    private Store warehouse;
    private Store shop;
    private long staffAtShop;
    private long openShiftsAtShop;

    @BeforeEach
    void setUp() throws Exception {
        warehouse = Store.builder().storeId(2).storeCode("WH-HN-01").storeName("Kho Trung Tâm HN").address("Từ Liêm")
                .isWarehouse(true).isActive(true).build();
        shop = Store.builder().storeId(1).storeCode("ST-HN-01").storeName("LoveTee Flagship").address("Cầu Giấy")
                .isWarehouse(false).isActive(true).build();
        when(repository.findById(1)).thenReturn(Optional.of(shop));
        when(repository.findById(2)).thenReturn(Optional.of(warehouse));
        when(repository.findFirstByIsWarehouseTrueAndIsActiveTrueOrderByStoreIdAsc()).thenReturn(Optional.of(warehouse));
        when(repository.saveAndFlush(any(Store.class))).thenAnswer(call -> {
            Store store = call.getArgument(0);
            if (store.getStoreId() == null) {
                store.setStoreId(7);
            }
            return store;
        });
        when(repository.findByStoreCode(anyString())).thenReturn(Optional.empty());
        doAnswer(call -> {
            RowCallbackHandler handler = call.getArgument(2);
            ResultSet rs = mock(ResultSet.class);
            when(rs.getInt("store_id")).thenReturn(1);
            when(rs.getLong("active_staff")).thenReturn(staffAtShop);
            when(rs.getLong("open_shifts")).thenReturn(openShiftsAtShop);
            handler.processRow(rs);
            return null;
        }).when(jdbc).query(anyString(), any(SqlParameterSource.class), any(RowCallbackHandler.class));
    }

    @Test
    void aNewStoreGetsAGeneratedCode() {
        StoreResponse created = service.create(request("LoveTee Đà Nẵng", false));

        assertThat(created.storeCode()).isEqualTo("CH007");
        assertThat(created.isActive()).isTrue();
    }

    @Test
    void aSecondActiveWarehouseIsRefused() {
        assertThatThrownBy(() -> service.create(request("Kho 2", true)))
                .isInstanceOf(ConflictException.class).hasMessageContaining("WH-HN-01");
    }

    @Test
    void theOnlyActiveWarehouseCannotBeTurnedOffOrMadeAStore() {
        assertThatThrownBy(() -> service.setStatus(2, false)).isInstanceOf(ConflictException.class);
        assertThatThrownBy(() -> service.update(2, request("Kho Trung Tâm HN", false))).isInstanceOf(ConflictException.class);
        assertThat(warehouse.getIsActive()).isTrue();
    }

    @Test
    void aStoreWithStaffOrAnOpenShiftStaysOn() {
        staffAtShop = 2;
        openShiftsAtShop = 1;

        assertThatThrownBy(() -> service.setStatus(1, false))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("2 nhân viên").hasMessageContaining("1 ca bán hàng");
        assertThat(shop.getIsActive()).isTrue();
    }

    @Test
    void anEmptyStoreCanBeTurnedOff() {
        service.setStatus(1, false);
        assertThat(shop.getIsActive()).isFalse();
    }

    private static StoreRequest request(String name, boolean warehouse) {
        StoreRequest request = new StoreRequest();
        request.setStoreName(name);
        request.setAddress("12 Bạch Đằng, Hải Châu, Đà Nẵng");
        request.setIsWarehouse(warehouse);
        return request;
    }
}
