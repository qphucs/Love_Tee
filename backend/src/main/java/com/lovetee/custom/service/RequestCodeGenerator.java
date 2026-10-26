package com.lovetee.custom.service;

import com.lovetee.custom.repository.CustomRequestRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;

/**
 * Request codes: "REQ" + yyyyMMdd + daily sequence (at least 4 digits), e.g. REQ202610070001.
 * The max lookup holds an UPDLOCK/HOLDLOCK range lock until the creating transaction commits,
 * so concurrent requests receive different codes.
 */
@Component
@RequiredArgsConstructor
public class RequestCodeGenerator {

    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("yyyyMMdd");

    private final CustomRequestRepository customRequestRepository;

    @Transactional(propagation = Propagation.MANDATORY)
    public String nextCode() {
        String prefix = "REQ" + LocalDate.now().format(DAY);
        Long max = customRequestRepository.findMaxCodeNumber(prefix);
        return prefix + String.format("%04d", (max == null ? 0 : max) + 1);
    }
}
