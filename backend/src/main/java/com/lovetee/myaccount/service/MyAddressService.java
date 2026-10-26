package com.lovetee.myaccount.service;

import com.lovetee.address.AddressCatalog;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.FieldErrorResponse;
import com.lovetee.common.util.Masking;
import com.lovetee.customer.entity.CustomerAddress;
import com.lovetee.customer.repository.CustomerAddressRepository;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.myaccount.dto.AddressDtos.AddressRequest;
import com.lovetee.myaccount.dto.AddressDtos.AddressView;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Objects;

/**
 * Address book of the signed-in customer. Rules: at most MAX_ACTIVE active addresses; exactly one default while any is
 * left (setting a new default clears the old one in the same transaction; deleting the default promotes the most
 * recently changed address); no two identical active addresses; soft delete (orders keep their own snapshot, so
 * changing or deleting an address never touches past orders). Every change locks the customer row first, so two
 * requests of the same customer cannot break the rules. Another customer's address answers 404.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class MyAddressService {

    public static final int MAX_ACTIVE = 20;

    private final CustomerAddressRepository addressRepository;
    private final CustomerProfileRepository customerProfileRepository;
    private final AddressCatalog catalog;
    private final Clock clock;

    @Transactional(readOnly = true)
    public List<AddressView> list(Long customerId) {
        return addressRepository.findActive(customerId).stream().map(MyAddressService::toView).toList();
    }

    /** Receiver written on an invoice (a snapshot: later changes of the address do not touch the order). */
    public record Receiver(String name, String phone, String fullAddress) {
    }

    /** The receiver of an order delivered to an address of the customer's book (another customer's address → 404). */
    @Transactional(readOnly = true)
    public Receiver receiverOf(Long customerId, Long addressId) {
        CustomerAddress address = usableAddress(customerId, addressId.intValue());
        return new Receiver(address.getRecipientName(), address.getPhone(), address.fullAddress());
    }

    /** An address of the customer that can be used for an order (checkout). */
    @Transactional(readOnly = true)
    public CustomerAddress usableAddress(Long customerId, Integer addressId) {
        CustomerAddress address = own(customerId, addressId);
        if (address.needsUpdate()) {
            throw new BadRequestException("Địa chỉ này cần cập nhật Tỉnh / Thành phố và Phường / Xã theo đơn vị hành chính mới",
                    List.of(new FieldErrorResponse("addressId", "Địa chỉ cần cập nhật trước khi dùng")));
        }
        return address;
    }

    public AddressView create(Long customerId, AddressRequest request) {
        lockCustomer(customerId);
        if (addressRepository.countByCustomerIdAndIsActiveTrue(customerId) >= MAX_ACTIVE) {
            throw new ConflictException("Sổ địa chỉ đã có " + MAX_ACTIVE + " địa chỉ. Hãy xoá bớt địa chỉ không dùng trước khi thêm mới.");
        }
        CustomerAddress address = CustomerAddress.builder().customerId(customerId).build();
        apply(address, request);
        ensureNotDuplicate(customerId, address, null);
        boolean first = addressRepository.findActive(customerId).isEmpty();
        boolean makeDefault = first || Boolean.TRUE.equals(request.getIsDefault());
        LocalDateTime now = now();
        address.setCreatedAt(now);
        address.setUpdatedAt(now);
        if (makeDefault) {
            clearDefault(customerId, null);
        }
        address.setIsDefault(makeDefault);
        return toView(addressRepository.saveAndFlush(address));
    }

    public AddressView update(Long customerId, Integer addressId, AddressRequest request) {
        lockCustomer(customerId);
        CustomerAddress address = own(customerId, addressId);
        apply(address, request);
        ensureNotDuplicate(customerId, address, addressId);
        address.setUpdatedAt(now());
        // the default can only move to another address (there is always one): "false" on the default is ignored
        if (Boolean.TRUE.equals(request.getIsDefault()) && !Boolean.TRUE.equals(address.getIsDefault())) {
            clearDefault(customerId, addressId);
            address.setIsDefault(true);
        }
        return toView(addressRepository.saveAndFlush(address));
    }

    public AddressView setDefault(Long customerId, Integer addressId) {
        lockCustomer(customerId);
        CustomerAddress address = own(customerId, addressId);
        if (!Boolean.TRUE.equals(address.getIsDefault())) {
            clearDefault(customerId, addressId);
            address.setIsDefault(true);
            address.setUpdatedAt(now());
            addressRepository.saveAndFlush(address);
        }
        return toView(address);
    }

    /** Soft delete. Deleting the default makes the most recently changed remaining address the default. */
    public List<AddressView> deactivate(Long customerId, Integer addressId, boolean isActive) {
        if (isActive) {
            throw new BadRequestException("Địa chỉ đã xoá không khôi phục được, hãy thêm lại địa chỉ mới");
        }
        lockCustomer(customerId);
        CustomerAddress address = own(customerId, addressId);
        boolean wasDefault = Boolean.TRUE.equals(address.getIsDefault());
        address.setIsActive(false);
        address.setIsDefault(false);
        address.setUpdatedAt(now());
        addressRepository.saveAndFlush(address);
        if (wasDefault) {
            addressRepository.findActive(customerId).stream()
                    .max((a, b) -> {
                        int byDate = a.getUpdatedAt().compareTo(b.getUpdatedAt());
                        return byDate != 0 ? byDate : Integer.compare(a.getAddressId(), b.getAddressId());
                    })
                    .ifPresent(next -> {
                        next.setIsDefault(true);
                        addressRepository.saveAndFlush(next);
                    });
        }
        return list(customerId);
    }

    // ---------------------------------------------------------------- helpers

    private void apply(CustomerAddress address, AddressRequest request) {
        List<FieldErrorResponse> errors = new ArrayList<>();
        AddressCatalog.Province province = catalog.province(request.getProvinceCode()).orElse(null);
        if (province == null) {
            errors.add(new FieldErrorResponse("provinceCode", "Tỉnh / thành phố không hợp lệ"));
        }
        AddressCatalog.Ward ward = province == null ? null : catalog.ward(province.code(), request.getWardCode()).orElse(null);
        if (province != null && ward == null) {
            errors.add(new FieldErrorResponse("wardCode", "Phường / xã không thuộc " + province.fullName()));
        }
        String label = request.getLabel() == null || request.getLabel().isBlank() ? CustomerAddress.LABEL_HOME : request.getLabel();
        String labelName = request.getLabelName() == null || request.getLabelName().isBlank() ? null : request.getLabelName().trim();
        if (!errors.isEmpty()) {
            throw new BadRequestException(errors.get(0).message(), errors);
        }
        address.setRecipientName(request.getRecipientName().trim().replaceAll("\\s+", " "));
        address.setPhone(request.getPhone().trim());
        address.setProvinceCode(province.code());
        address.setProvinceName(province.fullName());
        address.setWardCode(ward.code());
        address.setWardName(ward.fullName());
        address.setStreetAddress(request.getStreetAddress().trim().replaceAll("\\s+", " "));
        address.setLabel(label);
        address.setLabelName(CustomerAddress.LABEL_OTHER.equals(label) ? labelName : null);
        // the former three-level codes do not describe the new units any more
        address.setProvinceId(null);
        address.setDistrictId(null);
    }

    /** Same recipient, phone, province, ward and street (ignoring case and extra spaces) as another active address. */
    private void ensureNotDuplicate(Long customerId, CustomerAddress candidate, Integer exceptId) {
        boolean duplicate = addressRepository.findActive(customerId).stream()
                .filter(other -> !Objects.equals(other.getAddressId(), exceptId))
                .anyMatch(other -> Objects.equals(other.getProvinceCode(), candidate.getProvinceCode())
                        && Objects.equals(other.getWardCode(), candidate.getWardCode())
                        && same(other.getStreetAddress(), candidate.getStreetAddress())
                        && same(other.getRecipientName(), candidate.getRecipientName())
                        && Objects.equals(other.getPhone(), candidate.getPhone()));
        if (duplicate) {
            throw new ConflictException("Địa chỉ này đã có trong sổ địa chỉ của bạn");
        }
    }

    private static boolean same(String a, String b) {
        return a != null && b != null
                && a.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT).equals(b.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT));
    }

    /** Clears the current default (flushed first: UX_customer_addresses_default allows one at a time). */
    private void clearDefault(Long customerId, Integer exceptId) {
        for (CustomerAddress other : addressRepository.findActive(customerId)) {
            if (Boolean.TRUE.equals(other.getIsDefault()) && !Objects.equals(other.getAddressId(), exceptId)) {
                other.setIsDefault(false);
                addressRepository.saveAndFlush(other);
            }
        }
    }

    private CustomerAddress own(Long customerId, Integer addressId) {
        return addressRepository.findOwnActive(addressId, customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy địa chỉ #" + addressId));
    }

    private void lockCustomer(Long customerId) {
        customerProfileRepository.findForUpdate(customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy hồ sơ khách hàng"));
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
    }

    static AddressView toView(CustomerAddress a) {
        String labelText = switch (a.getLabel() == null ? CustomerAddress.LABEL_HOME : a.getLabel()) {
            case CustomerAddress.LABEL_OFFICE -> "Công ty";
            case CustomerAddress.LABEL_OTHER -> a.getLabelName() != null ? a.getLabelName() : "Khác";
            default -> "Nhà riêng";
        };
        return new AddressView(a.getAddressId(), a.getRecipientName(), a.getPhone(), Masking.phone(a.getPhone()),
                a.getProvinceCode(), a.getProvinceName(), a.needsUpdate() ? null : a.getWardCode(), a.getWardName(),
                a.getStreetAddress(), a.fullAddress(), a.getLabel(), a.getLabelName(), labelText,
                Boolean.TRUE.equals(a.getIsDefault()), a.needsUpdate(), a.getUpdatedAt());
    }
}
