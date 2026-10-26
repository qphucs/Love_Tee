package com.lovetee.checkout.service;

import com.lovetee.checkout.repository.InvoiceRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;

/**
 * Invoice codes: "INV" + yyyyMMdd + daily sequence (at least 4 digits), e.g. INV202610070001.
 * Must run inside the transaction that saves the invoice: the max lookup holds a range lock until commit.
 */
@Component
@RequiredArgsConstructor
public class InvoiceCodeGenerator {

    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("yyyyMMdd");

    private final InvoiceRepository invoiceRepository;

    @Transactional(propagation = Propagation.MANDATORY)
    public String nextCode() {
        String prefix = "INV" + LocalDate.now().format(DAY);
        Long max = invoiceRepository.findMaxCodeNumber(prefix);
        return prefix + String.format("%04d", (max == null ? 0 : max) + 1);
    }
}
