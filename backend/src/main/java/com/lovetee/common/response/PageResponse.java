package com.lovetee.common.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.domain.Page;

import java.util.List;
import java.util.function.Function;

/**
 * Paging shape from the API contract: { items, page, size, totalItems, totalPages }. page is zero-based.
 * The same values are also sent with the Spring names content and totalElements.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PageResponse<T> {
    private List<T> items;
    private int page;
    private int size;
    private long totalItems;
    private int totalPages;

    /** Same list as items (Spring Page name). */
    public List<T> getContent() {
        return items;
    }

    /** Same number as totalItems (Spring Page name). */
    public long getTotalElements() {
        return totalItems;
    }

    /** A page built from a list already cut by the query (plain SQL with OFFSET / FETCH). */
    public static <T> PageResponse<T> of(List<T> items, int page, int size, long totalItems) {
        return PageResponse.<T>builder()
                .items(items)
                .page(page)
                .size(size)
                .totalItems(totalItems)
                .totalPages(size <= 0 ? 0 : (int) Math.ceil(totalItems / (double) size))
                .build();
    }

    /** One page of a list built in memory (rows computed by the service, e.g. effective voucher statuses). */
    public static <T> PageResponse<T> slice(List<T> all, int page, int size) {
        int pageSize = size <= 0 ? 10 : Math.min(size, 100);
        int pageIndex = Math.max(page, 0);
        int from = Math.min(pageIndex * pageSize, all.size());
        int to = Math.min(from + pageSize, all.size());
        return of(all.subList(from, to), pageIndex, pageSize, all.size());
    }

    public static <E, T> PageResponse<T> from(Page<E> page, Function<E, T> mapper) {
        return PageResponse.<T>builder()
                .items(page.getContent().stream().map(mapper).toList())
                .page(page.getNumber())
                .size(page.getSize())
                .totalItems(page.getTotalElements())
                .totalPages(page.getTotalPages())
                .build();
    }
}
