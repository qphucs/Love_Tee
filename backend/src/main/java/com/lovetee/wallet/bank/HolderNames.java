package com.lovetee.wallet.bank;

import java.text.Normalizer;
import java.util.Locale;

/**
 * Account holder names as banks print them: IN HOA KHÔNG DẤU, one space between words ("Phạm  Thu hiền" →
 * "PHAM THU HIEN"). Two names are the same person when their normalized forms are equal.
 */
public final class HolderNames {

    private HolderNames() {
    }

    public static String normalize(String name) {
        if (name == null) {
            return "";
        }
        String noMarks = Normalizer.normalize(name.replace('đ', 'd').replace('Đ', 'D'), Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "");
        return noMarks.toUpperCase(Locale.ROOT).replaceAll("[^A-Z ]", " ").trim().replaceAll(" +", " ");
    }

    public static boolean sameName(String a, String b) {
        String left = normalize(a);
        return !left.isEmpty() && left.equals(normalize(b));
    }
}
