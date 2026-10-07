package com.lovetee.custom.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.math.BigDecimal;

/** Operating parameters of the Custom Couple T-shirt module (application.yml, prefix lovetee.custom). */
@ConfigurationProperties(prefix = "lovetee.custom")
public record CustomProperties(
        int quoteValidDays,
        int maxOpenRequestsPerCustomer,
        int maxImageMb,
        int maxPreviewMb,
        int minImagePx,
        int maxTextPrint,
        int maxTextEmbroidery,
        BigDecimal maxApprovedFee,
        Shipping shipping,
        String uploadDir) {

    public record Shipping(BigDecimal flatFee, BigDecimal freeThreshold) {
    }

    public long maxImageBytes() {
        return maxImageMb * 1024L * 1024L;
    }

    public long maxPreviewBytes() {
        return maxPreviewMb * 1024L * 1024L;
    }
}
