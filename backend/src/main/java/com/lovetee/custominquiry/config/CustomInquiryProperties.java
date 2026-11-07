package com.lovetee.custominquiry.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** Limits of the custom inquiry form (application.yml, prefix lovetee.custom-inquiry). */
@ConfigurationProperties(prefix = "lovetee.custom-inquiry")
public record CustomInquiryProperties(
        int maxImages,
        int maxImageMb,
        int maxPendingPerCustomer,
        /** Hotline / Zalo of the shop quoted in the notifications, digits only (0399182294). */
        String hotline,
        /** Folder of the reference images, outside the public /uploads/** folder. */
        String privateUploadDir) {

    /** 0399182294 -> "0399 182 294". */
    public String hotlineDisplay() {
        return hotline.length() == 10 ? hotline.substring(0, 4) + " " + hotline.substring(4, 7) + " " + hotline.substring(7) : hotline;
    }

    public long maxImageBytes() {
        return maxImageMb * 1024L * 1024L;
    }
}
