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
    /** Set by the service for a staff member (not admin): only the invoices he or she sold. Not a request parameter. */
    private Integer sellerStaffId;
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
    private LocalDate fromDate;
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
    private LocalDate toDate;
}
