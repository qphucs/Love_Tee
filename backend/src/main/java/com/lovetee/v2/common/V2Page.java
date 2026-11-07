package com.lovetee.v2.common;

import com.lovetee.common.response.PageResponse;

import java.util.List;

/** A page of API v2: { items, page, size, totalItems, totalPages }, page is zero-based. No duplicate names. */
public record V2Page<T>(List<T> items, int page, int size, long totalItems, int totalPages) {

    public static <T> V2Page<T> of(PageResponse<T> page) {
        return new V2Page<>(page.getItems(), page.getPage(), page.getSize(), page.getTotalItems(), page.getTotalPages());
    }

    /** One page of a list the service builds in memory (already filtered and sorted). */
    public static <T> V2Page<T> slice(List<T> all, V2Paging paging) {
        int from = Math.min(paging.page() * paging.size(), all.size());
        int to = Math.min(from + paging.size(), all.size());
        return new V2Page<>(all.subList(from, to), paging.page(), paging.size(), all.size(),
                (int) Math.ceil(all.size() / (double) paging.size()));
    }
}
