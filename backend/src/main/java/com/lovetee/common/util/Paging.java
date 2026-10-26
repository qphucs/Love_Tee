package com.lovetee.common.util;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

/** Bounds of the page parameters of every list: page >= 0, 1 <= size <= MAX_SIZE (default 10). */
public final class Paging {

    public static final int DEFAULT_SIZE = 10;
    public static final int MAX_SIZE = 100;

    private Paging() {
    }

    public static int page(int page) {
        return Math.max(page, 0);
    }

    public static int size(int size) {
        return size <= 0 ? DEFAULT_SIZE : Math.min(size, MAX_SIZE);
    }

    public static PageRequest of(int page, int size, Sort sort) {
        return PageRequest.of(page(page), size(size), sort);
    }
}
