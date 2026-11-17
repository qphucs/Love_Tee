package com.lovetee.customer.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/**
 * customer_addresses: the address book of a customer. Province and ward are the two-level units in force since
 * 01/07/2025 (GSO codes + name snapshots). Rows written before migration 007 only have the former province_id /
 * district_id / ward_code; they are kept and shown as "Cần cập nhật" until the customer picks the new units.
 * Soft delete: is_active = 0. At most one active default per customer (UX_customer_addresses_default).
 */
@Entity
@Table(name = "customer_addresses")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CustomerAddress {

    /** home | office | other (CK_customer_addresses_label). */
    public static final String LABEL_HOME = "home";
    public static final String LABEL_OFFICE = "office";
    public static final String LABEL_OTHER = "other";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "address_id")
    private Integer addressId;

    @Column(name = "customer_id", nullable = false)
    private Long customerId;

    @Column(name = "recipient_name", nullable = false, length = 100)
    private String recipientName;

    @Column(name = "phone", nullable = false, length = 20)
    private String phone;

    /** Codes of the former three-level lists (rows written before migration 007 only). */
    @Column(name = "province_id")
    private Integer provinceId;

    @Column(name = "district_id")
    private Integer districtId;

    /** Ward code: the GSO code of the new ward (or the former code on rows written before migration 007). */
    @Column(name = "ward_code", length = 20)
    private String wardCode;

    @Column(name = "province_code", length = 10)
    private String provinceCode;

    @Column(name = "province_name", length = 100)
    private String provinceName;

    @Column(name = "ward_name", length = 100)
    private String wardName;

    /** House number, street, building... (the part below the ward). */
    @Column(name = "street_address", nullable = false, columnDefinition = "NVARCHAR(MAX)")
    private String streetAddress;

    @Column(name = "label", nullable = false, length = 10)
    @Builder.Default
    private String label = LABEL_HOME;

    /** Own name of an "other" label, at most 30 characters. */
    @Column(name = "label_name", length = 30)
    private String labelName;

    @Column(name = "is_default", nullable = false)
    @Builder.Default
    private Boolean isDefault = false;

    @Column(name = "is_active", nullable = false)
    @Builder.Default
    private Boolean isActive = true;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    /** Written before the two-level units: the new province / ward must be chosen before the address is used. */
    public boolean needsUpdate() {
        return provinceCode == null || provinceName == null || wardName == null;
    }

    /** "12 Nguyễn Trãi, Phường Bến Thành, Thành phố Hồ Chí Minh" (snapshot written on the invoice). */
    public String fullAddress() {
        StringBuilder text = new StringBuilder(streetAddress == null ? "" : streetAddress.trim());
        if (wardName != null) {
            text.append(", ").append(wardName);
        }
        if (provinceName != null) {
            text.append(", ").append(provinceName);
        }
        return text.toString();
    }

    @PrePersist
    protected void onCreate() {
        LocalDateTime now = LocalDateTime.now();
        if (createdAt == null) {
            createdAt = now;
        }
        if (updatedAt == null) {
            updatedAt = now;
        }
    }
}
