package com.lovetee.common.search;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class TextFoldTest {

    @Test
    void foldRemovesMarksAndCase() {
        assertThat(TextFold.fold("Nguyễn Văn Đức")).isEqualTo("nguyen van duc");
        assertThat(TextFold.fold(null)).isEmpty();
    }

    @Test
    void matchesIgnoresCaseMarksAndNullTexts() {
        assertThat(TextFold.matches("nguyen", "Nguyễn Thị Lan", null)).isTrue();
        assertThat(TextFold.matches("duc", "Đức", "0901234567")).isTrue();
        assertThat(TextFold.matches("  ", "anything")).isTrue();
        assertThat(TextFold.matches("khong co", "Nguyễn Thị Lan")).isFalse();
    }
}
