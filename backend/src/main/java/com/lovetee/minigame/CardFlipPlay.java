package com.lovetee.minigame;

import com.lovetee.voucher.entity.CustomerVoucher;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "card_flip_plays", uniqueConstraints = @UniqueConstraint(columnNames = {"customer_id", "played_on", "play_no"}))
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
    /** Claw position 0-5 chosen by the customer (display only, the server draws the prize). */
    @Column(name = "card_index", nullable = false)
    private Integer cardIndex;
    /** 1-3: the n-th play of the customer that Vietnam day. */
    @Column(name = "play_no", nullable = false)
    private Integer playNo;
    /** voucher | gift | miss. */
    @Column(name = "prize_type", nullable = false, length = 10)
    private String prizeType;
    /** The private voucher won; null for a miss. */
    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "customer_voucher_id")
    private CustomerVoucher reward;
}
