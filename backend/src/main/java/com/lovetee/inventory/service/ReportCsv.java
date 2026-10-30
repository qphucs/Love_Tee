package com.lovetee.inventory.service;

import com.lovetee.inventory.dto.StockDtos.ReportRow;
import com.lovetee.inventory.dto.StockDtos.ReportTotals;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * The "Xuất nhập tồn" report as a CSV that opens in Excel with Vietnamese text: UTF-8 with a byte order mark and a
 * semicolon separator (announced by a "sep=;" first line, because Excel of a Vietnamese Windows splits on ";"). Text cells
 * that would start a formula (= + - @) get a leading quote so Excel never runs them.
 */
final class ReportCsv {

    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final String SEPARATOR = ";";
    private static final String NEW_LINE = "\r\n";

    private ReportCsv() {
    }

    static byte[] of(LocalDate from, LocalDate to, List<ReportRow> rows, ReportTotals totals) {
        StringBuilder csv = new StringBuilder("﻿").append("sep=;").append(NEW_LINE);
        csv.append(line("Báo cáo xuất nhập tồn", "Từ ngày " + from.format(DAY), "Đến ngày " + to.format(DAY))).append(NEW_LINE);
        csv.append(line("Mã SP", "Tên sản phẩm", "SKU", "Size", "Màu", "Tồn đầu kỳ", "Nhập kho", "Hoàn kho (huỷ đơn)",
                "Xuất bán", "Xuất khác", "Kiểm kê (+/-)", "Tồn cuối kỳ")).append(NEW_LINE);
        for (ReportRow row : rows) {
            csv.append(line(row.productCode(), row.productName(), row.sku(), row.size(), row.color(), row.opening(),
                    row.received(), row.returned(), row.sold(), row.otherOut(), row.adjustment(), row.closing())).append(NEW_LINE);
        }
        csv.append(line("Tổng cộng", totals.skuCount() + " SKU", "", "", "", totals.opening(), totals.received(),
                totals.returned(), totals.sold(), totals.otherOut(), totals.adjustment(), totals.closing())).append(NEW_LINE);
        return csv.toString().getBytes(StandardCharsets.UTF_8);
    }

    private static String line(Object... cells) {
        return Stream.of(cells).map(ReportCsv::cell).collect(Collectors.joining(SEPARATOR));
    }

    static String cell(Object value) {
        if (value == null) {
            return "";
        }
        if (value instanceof Number) {
            return value.toString();
        }
        String text = value.toString();
        if (!text.isEmpty() && "=+-@".indexOf(text.charAt(0)) >= 0) {
            text = "'" + text;
        }
        boolean quote = text.contains(SEPARATOR) || text.contains("\"") || text.contains("\n") || text.contains("\r");
        return quote ? "\"" + text.replace("\"", "\"\"") + "\"" : text;
    }
}
