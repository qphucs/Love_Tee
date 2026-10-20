package com.lovetee.shop;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** store_settings: the information of the one shop (exactly one row, id 1). */
@Entity
@Table(name = "store_settings")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class StoreSettings {

    public static final int ID = 1;

    @Id
    @Column(name = "store_settings_id")
    private Integer storeSettingsId;

    @Column(name = "store_name", nullable = false, length = 100)
    private String storeName;

    @Column(name = "phone", length = 20)
    private String phone;

    @Column(name = "email", length = 255)
    private String email;

    @Column(name = "address", length = 500)
    private String address;

    @Column(name = "receipt_footer", length = 255)
    private String receiptFooter;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @Column(name = "updated_by_account_id")
    private Integer updatedByAccountId;
}
