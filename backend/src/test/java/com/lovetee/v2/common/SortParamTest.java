package com.lovetee.v2.common;

import com.lovetee.common.exception.BadRequestException;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** sort=field,dir and page / size of API v2 are checked, never silently changed. */
class SortParamTest {

    @Test
    void readsFieldAndDirection() {
        assertThat(SortParam.parse(null, "createdAt,desc", List.of("createdAt", "name")).value()).isEqualTo("createdAt,desc");
        assertThat(SortParam.parse("name", "createdAt,desc", List.of("createdAt", "name")).value()).isEqualTo("name,asc");
        assertThat(SortParam.parse(" name,DESC ", "createdAt,desc", List.of("createdAt", "name")).descending()).isTrue();
    }

    @Test
    void pairsLimitTheDirections() {
        List<String> pairs = List.of("createdAt,desc", "price,asc", "price,desc");
        assertThat(SortParam.parse("price,desc", "createdAt,desc", pairs).value()).isEqualTo("price,desc");
        assertThatThrownBy(() -> SortParam.parse("createdAt,asc", "createdAt,desc", pairs))
                .isInstanceOf(BadRequestException.class);
    }

    @Test
    void unknownSortIsA400OnTheSortField() {
        assertThatThrownBy(() -> SortParam.parse("password,asc", "name", List.of("name")))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("password")
                .satisfies(e -> assertThat(((BadRequestException) e).getFieldErrors().get(0).field()).isEqualTo("sort"));
        assertThatThrownBy(() -> SortParam.parse("name,up", "name", List.of("name"))).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> SortParam.parse("name,asc,x", "name", List.of("name"))).isInstanceOf(BadRequestException.class);
    }

    @Test
    void pagingIsCheckedAndSliced() {
        assertThatThrownBy(() -> V2Paging.of(-1, 10)).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> V2Paging.of(0, 0)).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> V2Paging.of(0, 101)).isInstanceOf(BadRequestException.class);
        V2Page<Integer> second = V2Page.slice(List.of(1, 2, 3, 4, 5), V2Paging.of(1, 2));
        assertThat(second.items()).containsExactly(3, 4);
        assertThat(second.totalItems()).isEqualTo(5);
        assertThat(second.totalPages()).isEqualTo(3);
        assertThat(V2Page.slice(List.of(1, 2), V2Paging.of(5, 2)).items()).isEmpty();
    }
}
