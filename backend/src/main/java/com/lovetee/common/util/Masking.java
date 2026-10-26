package com.lovetee.common.util;

/**
 * Sensitive values are only shown partly: email "cu***1@gmail.com", phone "090****567", bank account "****6789",
 * person name "Phạm T*** H***". Changing them goes through a separate flow that asks for the password again.
 */
public final class Masking {

    private Masking() {
    }

    /** "cus1@gmail.com" → "cu***1@gmail.com"; a one-character local part keeps only that character. */
    public static String email(String email) {
        if (email == null || email.isBlank()) {
            return null;
        }
        int at = email.indexOf('@');
        if (at <= 0) {
            return "***";
        }
        String local = email.substring(0, at);
        String head = local.length() <= 2 ? local.substring(0, 1) : local.substring(0, 2);
        String tail = local.length() <= 3 ? "" : local.substring(local.length() - 1);
        return head + "***" + tail + email.substring(at);
    }

    /** "0901234567" → "090****567". */
    public static String phone(String phone) {
        if (phone == null || phone.isBlank()) {
            return null;
        }
        String digits = phone.trim();
        if (digits.length() <= 6) {
            return "****" + digits.substring(Math.max(0, digits.length() - 2));
        }
        return digits.substring(0, 3) + "****" + digits.substring(digits.length() - 3);
    }

    /** "0123456789" → "****6789". */
    public static String accountNumber(String number) {
        if (number == null || number.isBlank()) {
            return null;
        }
        String digits = number.trim();
        return "****" + digits.substring(Math.max(0, digits.length() - 4));
    }

    /** "Phạm Thu Hiền" → "Phạm T*** H***": the family name and the first letter of every other word. */
    public static String personName(String fullName) {
        if (fullName == null || fullName.isBlank()) {
            return null;
        }
        String[] words = fullName.trim().split("\\s+");
        StringBuilder masked = new StringBuilder(words[0]);
        for (int i = 1; i < words.length; i++) {
            masked.append(' ').append(words[i].codePoints().limit(1)
                    .collect(StringBuilder::new, StringBuilder::appendCodePoint, StringBuilder::append)).append("***");
        }
        return masked.toString();
    }
}
