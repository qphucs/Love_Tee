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
    /** Set by the service for a staff member (not admin): every online order plus the counter invoices he or she sold. Not a request parameter. */
    private Integer sellerStaffId;
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
    private LocalDate fromDate;
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
    private LocalDate toDate;
    /**
     * Which date fromDate / toDate filter: "created" (default, the order date) or "completed" (the revenue date of the
     * dashboard, so a click on a day of the revenue chart lists exactly the invoices counted that day).
     */
    private String dateBy;

    public boolean byCompletionDate() {
        return "completed".equals(dateBy);
    }
}
