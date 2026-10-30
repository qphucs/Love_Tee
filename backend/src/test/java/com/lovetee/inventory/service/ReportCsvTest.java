package com.lovetee.inventory.service;

import com.lovetee.inventory.dto.StockDtos.ReportRow;
import com.lovetee.inventory.dto.StockDtos.ReportTotals;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** The report file opens in Excel with Vietnamese text and never runs a cell as a formula. */
class ReportCsvTest {

    private static final LocalDate FROM = LocalDate.of(2026, 10, 1);
    private static final LocalDate TO = LocalDate.of(2026, 10, 30);

    private static ReportRow row(String productName, String sku) {
        return new ReportRow(1, 1L, "SP000001", productName, sku, "M", "Trắng", 10, 5, 1, 4, 2, -1, 9);
    }

    private static String csv(List<ReportRow> rows) {
        ReportTotals totals = new ReportTotals(rows.size(), 10, 5, 1, 4, 2, -1, 9);
        return new String(ReportCsv.of(FROM, TO, rows, totals), StandardCharsets.UTF_8);
    }

    @Test
    void startsWithTheByteOrderMarkAndTheSeparatorHintForExcel() {
        byte[] bytes = ReportCsv.of(FROM, TO, List.of(), new ReportTotals(0, 0, 0, 0, 0, 0, 0, 0));

        assertThat(bytes[0] & 0xFF).isEqualTo(0xEF);
        assertThat(bytes[1] & 0xFF).isEqualTo(0xBB);
        assertThat(bytes[2] & 0xFF).isEqualTo(0xBF);
        assertThat(new String(bytes, StandardCharsets.UTF_8)).startsWith("﻿sep=;\r\n");
    }

    @Test
    void hasTheTitleThePeriodTheHeaderTheRowsAndTheTotals() {
        String[] lines = csv(List.of(row("Áo Thun Tình Yêu", "ATTY-M-W"))).split("\r\n");

        assertThat(lines[1]).isEqualTo("Báo cáo xuất nhập tồn;Từ ngày 01/10/2026;Đến ngày 30/10/2026");
        assertThat(lines[2]).startsWith("Mã SP;Tên sản phẩm;SKU;Size;Màu;Tồn đầu kỳ;Nhập kho;Hoàn kho (huỷ đơn);Xuất bán;Xuất khác;Kiểm kê (+/-);Tồn cuối kỳ");
        assertThat(lines[3]).isEqualTo("SP000001;Áo Thun Tình Yêu;ATTY-M-W;M;Trắng;10;5;1;4;2;-1;9");
        assertThat(lines[4]).isEqualTo("Tổng cộng;1 SKU;;;;10;5;1;4;2;-1;9");
    }

    @Test
    void aCellWithTheSeparatorOrQuotesIsQuoted() {
        assertThat(ReportCsv.cell("Áo; đôi")).isEqualTo("\"Áo; đôi\"");
        assertThat(ReportCsv.cell("Áo \"Love\"")).isEqualTo("\"Áo \"\"Love\"\"\"");
        assertThat(ReportCsv.cell("hai\ndòng")).isEqualTo("\"hai\ndòng\"");
        assertThat(ReportCsv.cell("Áo đôi")).isEqualTo("Áo đôi");
    }

    @Test
    void aTextThatWouldStartAFormulaIsDefused() {
        for (String formula : new String[]{"=SUM(A1)", "+1", "-2", "@cmd"}) {
            assertThat(ReportCsv.cell(formula)).startsWith("'" + formula.charAt(0));
        }
        // numbers (also negative ones) stay numbers
        assertThat(ReportCsv.cell(-1)).isEqualTo("-1");
        assertThat(ReportCsv.cell(null)).isEmpty();
    }

    @Test
    void aProductNameWithAFormulaDoesNotReachExcelAsOne() {
        String text = csv(List.of(row("=HYPERLINK(\"http://x\")", "SKU1")));
        assertThat(text).contains("'=HYPERLINK").doesNotContain(";=HYPERLINK");
    }
}
