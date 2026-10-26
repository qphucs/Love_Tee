package com.lovetee.myaccount.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.lovetee.address.AddressCatalog;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.customer.entity.CustomerAddress;
import com.lovetee.customer.entity.CustomerProfile;
import com.lovetee.customer.repository.CustomerAddressRepository;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.myaccount.dto.AddressDtos.AddressRequest;
import com.lovetee.myaccount.dto.AddressDtos.AddressView;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Address book: at most 20, exactly one default, soft delete, no duplicates, another customer's address is 404. */
class MyAddressServiceTest {

    private static final long A = 1L;
    private static final long B = 2L;
    private static final AddressCatalog CATALOG = new AddressCatalog(new ObjectMapper());

    private final List<CustomerAddress> rows = new ArrayList<>();
    private final MutableClock clock = new MutableClock();
    private MyAddressService service;
    private String provinceCode;
    private List<AddressCatalog.Ward> wards;

    @BeforeEach
    void setUp() {
        CustomerAddressRepository addresses = mock(CustomerAddressRepository.class);
        CustomerProfileRepository profiles = mock(CustomerProfileRepository.class);
        when(profiles.findForUpdate(anyLong())).thenAnswer(call -> Optional.of(CustomerProfile.builder().customerId(call.getArgument(0)).build()));
        when(addresses.findActive(anyLong())).thenAnswer(call -> rows.stream()
                .filter(row -> row.getCustomerId().equals(call.getArgument(0)) && row.getIsActive())
                .sorted(Comparator.comparing((CustomerAddress row) -> !row.getIsDefault())
                        .thenComparing(CustomerAddress::getUpdatedAt, Comparator.reverseOrder()))
                .toList());
        when(addresses.findOwnActive(anyInt(), anyLong())).thenAnswer(call -> rows.stream()
                .filter(row -> row.getAddressId().equals(call.getArgument(0)) && row.getCustomerId().equals(call.getArgument(1))
                        && row.getIsActive())
                .findFirst());
        when(addresses.countByCustomerIdAndIsActiveTrue(anyLong())).thenAnswer(call -> rows.stream()
                .filter(row -> row.getCustomerId().equals(call.getArgument(0)) && row.getIsActive()).count());
        when(addresses.saveAndFlush(any(CustomerAddress.class))).thenAnswer(call -> {
            CustomerAddress row = call.getArgument(0);
            if (row.getAddressId() == null) {
                row.setAddressId(rows.size() + 1);
                rows.add(row);
            }
            // the database allows one active default per customer (UX_customer_addresses_default)
            long defaults = rows.stream().filter(other -> other.getCustomerId().equals(row.getCustomerId())
                    && other.getIsActive() && other.getIsDefault()).count();
            assertThat(defaults).as("active defaults of customer " + row.getCustomerId()).isLessThanOrEqualTo(1);
            return row;
        });
        service = new MyAddressService(addresses, profiles, CATALOG, clock);
        AddressCatalog.Province hcm = CATALOG.province("79").orElseThrow();
        provinceCode = hcm.code();
        wards = hcm.wards();
    }

    private AddressRequest request(String street) {
        AddressRequest request = new AddressRequest();
        request.setRecipientName("Nguyễn Trọng Anh");
        request.setPhone("0901234567");
        request.setProvinceCode(provinceCode);
        request.setWardCode(wards.get(0).code());
        request.setStreetAddress(street);
        return request;
    }

    private AddressView add(long customerId, String street) {
        clock.tick();
        return service.create(customerId, request(street));
    }

    @Test
    void theCatalogHas34ProvincesAnd3321Wards() {
        assertThat(CATALOG.provinces()).hasSize(34);
        assertThat(CATALOG.provinces().stream().mapToInt(p -> p.wards().size()).sum()).isEqualTo(3321);
        assertThat(CATALOG.source().version()).isNotBlank();
    }

    @Test
    void theFirstAddressIsTheDefaultAndNamesAreSnapshots() {
        AddressView first = add(A, "12 Nguyễn Trãi");
        assertThat(first.isDefault()).isTrue();
        assertThat(first.provinceName()).isEqualTo("Thành phố Hồ Chí Minh");
        assertThat(first.wardName()).isEqualTo(wards.get(0).fullName());
        assertThat(first.fullAddress()).isEqualTo("12 Nguyễn Trãi, " + wards.get(0).fullName() + ", Thành phố Hồ Chí Minh");
        assertThat(first.phoneMasked()).isEqualTo("090****567");
        assertThat(add(A, "34 Lê Lợi").isDefault()).isFalse();
    }

    @Test
    void exactlyOneDefaultAlways() {
        AddressView first = add(A, "1 Đường A");
        AddressView second = add(A, "2 Đường B");
        service.setDefault(A, second.addressId());
        assertThat(service.list(A)).filteredOn(AddressView::isDefault).singleElement()
                .extracting(AddressView::addressId).isEqualTo(second.addressId());

        AddressRequest third = request("3 Đường C");
        third.setIsDefault(true);
        clock.tick();
        AddressView created = service.create(A, third);
        assertThat(service.list(A)).filteredOn(AddressView::isDefault).singleElement()
                .extracting(AddressView::addressId).isEqualTo(created.addressId());
        assertThat(first.addressId()).isNotNull();
    }

    @Test
    void deletingTheDefaultPromotesTheMostRecentlyChangedAddress() {
        AddressView first = add(A, "1 Đường A");
        add(A, "2 Đường B");
        AddressView third = add(A, "3 Đường C");

        List<AddressView> left = service.deactivate(A, first.addressId(), false);

        assertThat(left).hasSize(2);
        assertThat(left).filteredOn(AddressView::isDefault).singleElement()
                .extracting(AddressView::addressId).isEqualTo(third.addressId());
        assertThat(rows.get(0).getIsActive()).isFalse(); // soft delete: the row stays
    }

    @Test
    void atMostTwentyActiveAddresses() {
        for (int i = 1; i <= MyAddressService.MAX_ACTIVE; i++) {
            add(A, i + " Đường số " + i);
        }
        assertThatThrownBy(() -> add(A, "21 Đường số 21"))
                .isInstanceOf(ConflictException.class).hasMessageContaining("20 địa chỉ");
        // a deleted address frees a place
        service.deactivate(A, 5, false);
        assertThat(add(A, "21 Đường số 21").addressId()).isNotNull();
    }

    @Test
    void twoIdenticalAddressesAreRefused() {
        add(A, "12 Nguyễn Trãi");
        assertThatThrownBy(() -> add(A, "  12  nguyễn trãi "))
                .isInstanceOf(ConflictException.class).hasMessageContaining("đã có");
        // the same address of another customer is fine
        assertThat(add(B, "12 Nguyễn Trãi").isDefault()).isTrue();
    }

    @Test
    void aWardOfAnotherProvinceIsRefused() {
        AddressRequest wrong = request("1 Đường A");
        wrong.setWardCode(CATALOG.province("01").orElseThrow().wards().get(0).code());
        assertThatThrownBy(() -> service.create(A, wrong)).isInstanceOf(BadRequestException.class)
                .hasMessageContaining("không thuộc");
    }

    @Test
    void customerACannotTouchTheAddressesOfCustomerB() {
        AddressView ofB = add(B, "9 Đường của B");
        assertThatThrownBy(() -> service.update(A, ofB.addressId(), request("hack"))).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.setDefault(A, ofB.addressId())).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.deactivate(A, ofB.addressId(), false)).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.receiverOf(A, ofB.addressId().longValue())).isInstanceOf(ResourceNotFoundException.class);
        assertThat(service.list(B)).singleElement().extracting(AddressView::streetAddress).isEqualTo("9 Đường của B");
    }

    @Test
    void anOldAddressNeedsAnUpdateBeforeAnOrder() {
        rows.add(CustomerAddress.builder().addressId(99).customerId(A).recipientName("Cũ").phone("0901234567")
                .provinceId(1).districtId(2).wardCode("00001").streetAddress("Số 1").isDefault(true).isActive(true)
                .updatedAt(clock.now()).build());
        assertThat(service.list(A)).singleElement().satisfies(view -> assertThat(view.needsUpdate()).isTrue());
        assertThatThrownBy(() -> service.receiverOf(A, 99L)).isInstanceOf(BadRequestException.class).hasMessageContaining("cần cập nhật");

        AddressRequest fix = request("Số 1");
        service.update(A, 99, fix);
        assertThat(service.receiverOf(A, 99L).fullAddress()).contains("Thành phố Hồ Chí Minh");
    }

    /** A clock that moves one second per address, so "most recently changed" is well defined. */
    static final class MutableClock extends Clock {
        private Instant now = Instant.parse("2026-10-21T03:00:00Z");

        void tick() {
            now = now.plusSeconds(1);
        }

        java.time.LocalDateTime now() {
            return java.time.LocalDateTime.ofInstant(now, getZone());
        }

        @Override
        public ZoneId getZone() {
            return ZoneId.of("Asia/Ho_Chi_Minh");
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }
}
