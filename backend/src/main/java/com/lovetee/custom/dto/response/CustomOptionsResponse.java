package com.lovetee.custom.dto.response;

import java.math.BigDecimal;
import java.util.List;

/** GET /custom-requests/options (public): everything the design form needs. */
public record CustomOptionsResponse(
        List<Option> customTypes,
        List<PlacementOption> placements,
        List<FontOption> fonts,
        List<ColorOption> textColors,
        List<FeeOption> feeRules,
        Limits limits) {

    public record Option(String code, String label) {
    }

    /** customTypes = the custom types allowed at this position. */
    public record PlacementOption(String code, String label, List<String> customTypes) {
    }

    public record FontOption(String key, String label, String cssFamily, String googleFontUrl) {
    }

    public record ColorOption(String hex, String label) {
    }

    public record FeeOption(String ruleKey, String ruleName, BigDecimal feeAmount) {
    }

    public record Limits(int maxItems, int maxTextPrint, int maxTextEmbroidery, int maxImageMb, int maxPreviewMb,
                         int minImagePx, List<String> acceptedImageTypes, int maxOpenRequests, int quoteValidDays,
                         int maxCustomerNote, int maxWearerLabel) {
    }
}
