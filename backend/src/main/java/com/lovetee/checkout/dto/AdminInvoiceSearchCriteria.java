package com.lovetee.checkout.dto;

import lombok.Data;
import org.springframework.format.annotation.DateTimeFormat;

import java.time.LocalDate;

/** Query of GET /admin/invoices and GET /staff/invoices (API contract 14.1). */
@Data
public class AdminInvoiceSearchCriteria {
    /** Invoice code (contains). */
    private String keyword;
    /** Receiver or buyer phone (contains). */
    private String customerPhone;
    private String invoiceStatus;
    private String paymentStatus;
    private String invoiceChannel;
    /** Admin only: POS invoices of one store. Staff always see the POS invoices of their own store. */
    private Integer storeId;
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
    private LocalDate fromDate;
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
    private LocalDate toDate;
}
