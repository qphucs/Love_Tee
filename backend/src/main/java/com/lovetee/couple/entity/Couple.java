package com.lovetee.couple.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * couples: two customers together (active) or an invitation waiting for an answer (pending).
 * Love days are counted from paired_at (the moment the invited customer accepted), never edited afterwards.
 */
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

    /** The customer who sent the invitation. */
    @Column(name = "owner_customer_id", nullable = false)
    private Integer ownerCustomerId;

    /** Set when the invitation is accepted. */
    @Column(name = "partner_customer_id")
    private Integer partnerCustomerId;

    @Column(name = "couple_name", length = 100)
    private String coupleName;

    /** CAST(paired_at AS DATE) once active; the creation date while pending (NOT NULL column). */
    @Column(name = "anniversary_date", nullable = false)
    private LocalDate anniversaryDate;

    @Column(name = "couple_photo_url", length = 500)
    private String couplePhotoUrl;

    @Column(name = "shared_points", nullable = false)
    @Builder.Default
    private Integer sharedPoints = 0;

    /** pending, active, declined, cancelled, expired, archived (CK_couples_status). */
    @Column(name = "status", nullable = false, length = 20)
    private String status;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    /** Phone number typed by the inviter (kept for the inviter only). */
    @Column(name = "invited_phone", length = 20)
    private String invitedPhone;

    /** Customer owning that phone, when it is a customer who may receive the invitation; NULL otherwise. */
    @Column(name = "invited_customer_id")
    private Integer invitedCustomerId;

    @Column(name = "invite_expires_at")
    private LocalDateTime inviteExpiresAt;

    /** When the invitation was accepted: start of the love-day counter (to the second). */
    @Column(name = "paired_at")
    private LocalDateTime pairedAt;

    /** When a member left the couple. */
    @Column(name = "ended_at")
    private LocalDateTime endedAt;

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
        if (createdAt == null) {
            createdAt = now;
        }
        updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = LocalDateTime.now();
    }
}
