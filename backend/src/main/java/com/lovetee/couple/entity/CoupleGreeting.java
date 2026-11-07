package com.lovetee.couple.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** couple_greetings: the shop congratulated a couple on a coming moment (migration 014). */
@Entity
@Table(name = "couple_greetings")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CoupleGreeting {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "greeting_id")
    private Integer greetingId;

    @Column(name = "couple_id", nullable = false)
    private Integer coupleId;

    @Column(name = "moment_name", nullable = false, length = 150)
    private String momentName;

    /** The love day of the moment (100, 365, 1096...): one greeting per moment is enough. */
    @Column(name = "moment_days", nullable = false)
    private Integer momentDays;

    @Column(name = "message", nullable = false, length = 500)
    private String message;

    @Column(name = "customer_voucher_id")
    private Integer customerVoucherId;

    @Column(name = "sent_by_account_id")
    private Integer sentByAccountId;

    @Column(name = "sent_at", nullable = false, updatable = false)
    private LocalDateTime sentAt;
}
