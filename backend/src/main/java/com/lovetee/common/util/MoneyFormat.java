package com.lovetee.common.util;

import java.math.BigDecimal;
import java.text.NumberFormat;
import java.util.Locale;

/** Formats money for user-facing texts (notifications): 150000 -> "150.000 ₫". */
public final class MoneyFormat {

    private static final Locale VIETNAM = Locale.forLanguageTag("vi-VN");

    private MoneyFormat() {
    }

    public static String vnd(BigDecimal amount) {
        NumberFormat format = NumberFormat.getIntegerInstance(VIETNAM);
        return format.format(amount == null ? BigDecimal.ZERO : amount) + " ₫";
    }
}
