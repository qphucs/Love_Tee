package com.lovetee.checkout.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

/** GET /admin/invoices/{invoiceId}: the invoice (with timeline), its customer and the next allowed statuses. */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AdminInvoiceDetailResponse {
    private InvoiceDetailResponse invoice;
    private Customer customer;
    /** Statuses the invoice may move to now; the UI shows one button per entry. */
    private List<StatusOption> allowedNextStatuses;

    public record Customer(Long customerId, String customerCode, String fullName, String phone, String email) {
    }

    public record StatusOption(String code, String label) {
    }
}
