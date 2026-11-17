package com.lovetee.checkout.service;

import com.lovetee.checkout.entity.Invoice;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Arrays;
import java.util.Optional;

/**
 * The carriers an online order can be handed to (the shop picks one when it moves the order to shipping). The code is
 * what the web app sends and also starts the generated tracking code; the label is what the customer sees.
 */
public enum ShippingCarrier {
    GHN("GHN", "Giao Hàng Nhanh"),
    GHTK("GHTK", "Giao Hàng Tiết Kiệm"),
    VIETTEL_POST("VTP", "Viettel Post"),
    JT_EXPRESS("JNT", "J&T Express"),
    NINJA_VAN("NJV", "Ninja Van"),
    VNPOST("VNP", "VNPost (Bưu điện Việt Nam)"),
    SPX("SPX", "SPX Express"),
    AHAMOVE("AHM", "Ahamove");

    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("yyMMdd");

    private final String code;
    private final String label;

    ShippingCarrier(String code, String label) {
        this.code = code;
        this.label = label;
    }

    public String getCode() {
        return code;
    }

    public String getLabel() {
        return label;
    }

    /** By code ("GHN") or by name ("Giao Hàng Nhanh"), case ignored; empty when it is none of the carriers. */
    public static Optional<ShippingCarrier> find(String value) {
        if (value == null || value.isBlank()) {
            return Optional.empty();
        }
        String wanted = value.trim();
        return Arrays.stream(values())
                .filter(carrier -> carrier.code.equalsIgnoreCase(wanted) || carrier.label.equalsIgnoreCase(wanted))
                .findFirst();
    }

    /**
     * Tracking code of an invoice handed to this carrier: carrier code + day (yyMMdd) + invoice number (at least 6
     * digits), e.g. GHN261030000013. The invoice number makes it unique without any lookup.
     */
    public String trackingCode(Invoice invoice, LocalDate day) {
        return code + day.format(DAY) + String.format("%06d", invoice.getInvoiceId());
    }
}
