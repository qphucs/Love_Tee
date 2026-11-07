package com.lovetee.myaccount.service;

import java.security.SecureRandom;
import java.util.regex.Pattern;

/**
 * ID LoveTee: "LT-" + 6 characters drawn with SecureRandom from 31 easy-to-read characters (no 0 / O / 1 / I / L, so it
 * can be read aloud or typed from a photo). About 887 million values; uniqueness is checked by the caller.
 */
public final class LoveIdGenerator {

    static final String ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
    static final int LENGTH = 6;
    public static final Pattern FORMAT = Pattern.compile("^LT-[" + ALPHABET + "]{" + LENGTH + "}$");

    private static final SecureRandom RANDOM = new SecureRandom();

    private LoveIdGenerator() {
    }

    public static String next() {
        StringBuilder id = new StringBuilder("LT-");
        for (int i = 0; i < LENGTH; i++) {
            id.append(ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length())));
        }
        return id.toString();
    }

    /** "lt-abc 234" → "LT-ABC234" (what customers type); null when blank. */
    public static String normalize(String input) {
        if (input == null || input.isBlank()) {
            return null;
        }
        String text = input.trim().toUpperCase(java.util.Locale.ROOT).replaceAll("[\\s.]", "");
        if (!text.startsWith("LT-")) {
            text = text.startsWith("LT") ? "LT-" + text.substring(2) : "LT-" + text;
        }
        return text;
    }

    public static boolean isValid(String loveId) {
        return loveId != null && FORMAT.matcher(loveId).matches();
    }
}
