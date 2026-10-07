package com.lovetee.couple.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "couples")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Couple {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "couple_id")
    private Integer coupleId;

    @Column(name = "owner_customer_id", nullable = false)
    private Integer ownerCustomerId;

    @Column(name = "partner_customer_id")
    private Integer partnerCustomerId;

    @Column(name = "couple_name", length = 100)
    private String coupleName;

    @Column(name = "anniversary_date", nullable = false)
    private LocalDate anniversaryDate;

    @Column(name = "shared_points", nullable = false)
    @Builder.Default
    private Integer sharedPoints = 0;

    /** active, pending, archived (CK_couples_status). */
    @Column(name = "status", nullable = false, length = 20)
    @Builder.Default
    private String status = "active";

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    /** Customer invited as partner while the couple is pending (cleared when answered, cancelled or expired). */
    @Column(name = "invited_partner_customer_id")
    private Integer invitedPartnerCustomerId;

    @Column(name = "invited_at")
    private LocalDateTime invitedAt;

    /** Owner or partner. */
    public boolean hasMember(Integer customerId) {
        return customerId != null && (customerId.equals(ownerCustomerId) || customerId.equals(partnerCustomerId));
    }

    /** The other member of the couple, or null. */
    public Integer otherMember(Integer customerId) {
        if (customerId == null) {
            return null;
        }
        return customerId.equals(ownerCustomerId) ? partnerCustomerId : ownerCustomerId;
    }

    @PrePersist
    protected void onCreate() {
        LocalDateTime now = LocalDateTime.now();
        createdAt = now;
        updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = LocalDateTime.now();
    }
}
