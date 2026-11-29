package com.lovetee.minigame;

import com.lovetee.voucher.entity.CustomerVoucher;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "card_flip_plays", uniqueConstraints = @UniqueConstraint(columnNames = {"customer_id", "played_on"}))
@Getter
@Setter
public class CardFlipPlay {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "play_id")
    private Long playId;

    @Column(name = "customer_id", nullable = false)
    private Integer customerId;
    @Column(name = "played_on", nullable = false)
    private LocalDate playedOn;
    @Column(name = "played_at", nullable = false)
    private LocalDateTime playedAt;
    @Column(name = "card_index", nullable = false)
    private Integer cardIndex;
    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "customer_voucher_id", nullable = false, unique = true)
    private CustomerVoucher reward;
}
