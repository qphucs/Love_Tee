package com.lovetee.inventory.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.Generated;

import java.time.LocalDateTime;

/**
 * stock_documents: one stock receipt, stocktake or disposal of a store. Its lines are the stock_movements rows
 * carrying its document_id (written in the same transaction).
 */
@Entity
@Table(name = "stock_documents")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class StockDocument {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "document_id")
    private Integer documentId;

    /** PN000001 / PK000002 / PH000003: PERSISTED computed column, read back after the insert. */
    @Generated
    @Column(name = "document_code", insertable = false, updatable = false)
    private String documentCode;

    /** import | adjust | dispose (StockDocumentType). */
    @Column(name = "document_type", nullable = false, length = 20, updatable = false)
    private String documentType;

    @Column(name = "store_id", nullable = false, updatable = false)
    private Integer storeId;

    @Column(name = "supplier_name", length = 150)
    private String supplierName;

    @Column(name = "note", length = 255)
    private String note;

    @Column(name = "created_by_account_id", nullable = false, updatable = false)
    private Integer createdByAccountId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;
}
