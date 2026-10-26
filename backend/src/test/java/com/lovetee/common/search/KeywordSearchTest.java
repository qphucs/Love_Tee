package com.lovetee.common.search;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class KeywordSearchTest {

    @Test
    void blankKeywordMeansNoFilter() {
        assertThat(KeywordSearch.pattern(null)).isNull();
        assertThat(KeywordSearch.pattern("   ")).isNull();
    }

    @Test
    void keywordIsTrimmedAndWrappedForContains() {
        assertThat(KeywordSearch.pattern("  Nguyễn Văn ")).isEqualTo("%Nguyễn Văn%");
    }

    @Test
    void phoneSeparatorsAreRemoved() {
        assertThat(KeywordSearch.pattern("0901 234")).isEqualTo("%0901234%");
        assertThat(KeywordSearch.pattern("0901.234.567")).isEqualTo("%0901234567%");
        assertThat(KeywordSearch.pattern("0901-234-567")).isEqualTo("%0901234567%");
        // not a phone number: spaces kept
        assertThat(KeywordSearch.pattern("Áo 2024")).isEqualTo("%Áo 2024%");
    }

    @Test
    void likeWildcardsAreTakenLiterally() {
        assertThat(KeywordSearch.pattern("50%_[x]")).isEqualTo("%50[%][_][[]x]%");
    }

    @Test
    void nativeSqlComparesEveryColumnWithoutMarks() {
        assertThat(KeywordSearch.sqlAnyContains("keyword", "c.full_name", "c.phone"))
                .isEqualTo("(c.full_name COLLATE Latin1_General_CI_AI LIKE :keyword OR c.phone COLLATE Latin1_General_CI_AI LIKE :keyword)");
    }
}
