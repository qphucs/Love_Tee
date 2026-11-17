package com.lovetee.product.service;

import java.text.Normalizer;

/** A product name as it is stored: one form of each accented letter, no spaces around it, single spaces inside. */
public final class ProductNames {

    private ProductNames() {
    }

    public static String clean(String name) {
        return Normalizer.normalize(name, Normalizer.Form.NFC).replaceAll("[\\s\\u00A0]+", " ").trim();
    }
}
