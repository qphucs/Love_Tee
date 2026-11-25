package com.lovetee.dashboard;

import com.lovetee.dashboard.DashboardDtos.*;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Component;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.math.BigDecimal;
import java.time.format.DateTimeFormatter;
import java.util.List;

/**
 * The revenue report of the admin dashboard as an .xlsx file, four sheets:
 * Tổng quan (KPIs of the period and the period before), Doanh thu theo ngày / tháng (online, tại quầy, tổng),
 * Hoá đơn ghi nhận doanh thu (their "Tổng tiền" column adds up to the revenue: reconciliation) and Sản phẩm bán chạy.
 * Money cells are numbers (format #,##0 ₫) so the file can be summed and filtered in Excel.
 */
@Component
public class DashboardExcelExporter {

    static final String SHEET_OVERVIEW = "Tổng quan";
    static final String SHEET_REVENUE = "Doanh thu theo kỳ";
    static final String SHEET_INVOICES = "Hoá đơn ghi nhận DT";
    static final String SHEET_PRODUCTS = "Sản phẩm bán chạy";

    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter DATE_TIME = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm:ss");

    public byte[] export(Overview overview, List<RevenueInvoice> invoices, List<TopProduct> products) {
        try (Workbook workbook = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Styles styles = new Styles(workbook);
            overviewSheet(workbook, styles, overview, invoices.size());
            revenueSheet(workbook, styles, overview);
            invoiceSheet(workbook, styles, invoices);
            productSheet(workbook, styles, products);
            workbook.write(out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new UncheckedIOException("Không tạo được file Excel báo cáo doanh thu", e);
        }
    }

    private static void overviewSheet(Workbook workbook, Styles styles, Overview overview, int paidInvoices) {
        Sheet sheet = workbook.createSheet(SHEET_OVERVIEW);
        Kpis kpis = overview.kpis();
        Row title = sheet.createRow(0);
        text(title, 0, "BÁO CÁO DOANH THU LOVETEE", styles.title);
        String channelLabel = switch (overview.channel()) {
            case "online" -> "bán hàng online";
            case "pos" -> "bán hàng tại quầy";
            default -> "tất cả kênh bán hàng";
        };
        text(sheet.createRow(1), 0, "Từ " + overview.from().format(DATE) + " đến " + overview.to().format(DATE)
                + ". Doanh thu " + channelLabel + ": đơn đã hoàn thành và đã thanh toán, theo ngày hoàn thành"
                + ("online".equals(overview.channel()) ? "." : ", trừ hàng khách trả tại quầy theo ngày trả."), styles.text);

        header(sheet.createRow(3), styles, "Chỉ số", "Kỳ này", "Kỳ trước");
        moneyRow(sheet.createRow(4), styles, "Doanh thu", kpis.revenue(), kpis.previousRevenue());
        countRow(sheet.createRow(5), styles, "Số đơn (không tính huỷ / hoàn tiền)", kpis.orders(), kpis.previousOrders());
        countRow(sheet.createRow(6), styles, "Số hoá đơn ghi nhận doanh thu", paidInvoices, null);
        Row average = sheet.createRow(7);
        text(average, 0, "Giá trị trung bình mỗi hoá đơn", styles.text);
        money(average, 1, paidInvoices == 0 ? BigDecimal.ZERO
                : kpis.revenue().divide(BigDecimal.valueOf(paidInvoices), 0, java.math.RoundingMode.HALF_UP), styles.money);
        countRow(sheet.createRow(8), styles, "Đơn online chờ xác nhận (hiện tại)", kpis.pendingOnlineOrders(), null);

        NetRevenue net = overview.netRevenue();
        header(sheet.createRow(10), styles, "Doanh thu thuần", "Số tiền");
        moneyRow(sheet.createRow(11), styles, "Tiền hàng", net.goods(), null);
        moneyRow(sheet.createRow(12), styles, "+ Phí vận chuyển thu của khách", net.shipping(), null);
        moneyRow(sheet.createRow(13), styles, "= Doanh thu gộp", net.gross(), null);
        moneyRow(sheet.createRow(14), styles, "− Giảm giá (voucher)", net.discounts(), null);
        moneyRow(sheet.createRow(15), styles, "− Hoàn tiền (" + net.refundedInvoices() + " hoá đơn)", net.refunds(), null);
        moneyRow(sheet.createRow(16), styles, "− Khách trả hàng tại quầy (" + net.returnCount() + " phiếu, theo ngày trả)", net.returns(), null);
        moneyRow(sheet.createRow(17), styles, "= Doanh thu thuần", net.net(), null);

        CoupleRevenue couples = overview.coupleRevenue();
        header(sheet.createRow(19), styles, "Cặp đôi & Love Day", "Kỳ này");
        moneyRow(sheet.createRow(20), styles, "Doanh thu từ khách đang có cặp đôi", couples.revenue(), null);
        countRow(sheet.createRow(21), styles, "Số hoá đơn của cặp đôi", couples.invoices(), null);
        countRow(sheet.createRow(22), styles, "Lượt dùng voucher Love Day", couples.loveDayVoucherUses(), null);
        moneyRow(sheet.createRow(23), styles, "Tiền giảm từ voucher Love Day", couples.loveDayDiscount(), null);

        PaymentBreakdown payments = overview.paymentBreakdown();
        header(sheet.createRow(25), styles, "Phương thức thanh toán", "Số tiền đã thu");
        moneyRow(sheet.createRow(26), styles, "Tiền mặt / COD", payments.cash(), null);
        moneyRow(sheet.createRow(27), styles, "Chuyển khoản / VNPay", payments.bankTransfer(), null);
        autosize(sheet, 3);
    }

    private static void revenueSheet(Workbook workbook, Styles styles, Overview overview) {
        Sheet sheet = workbook.createSheet(SHEET_REVENUE);
        header(sheet.createRow(0), styles, overview.range().equals("12m") ? "Tháng" : "Ngày", "Online", "Tại quầy", "Tổng");
        int r = 1;
        for (RevenuePoint point : overview.revenue()) {
            Row row = sheet.createRow(r++);
            text(row, 0, point.label(), styles.center);
            money(row, 1, point.online(), styles.money);
            money(row, 2, point.pos(), styles.money);
            money(row, 3, point.online().add(point.pos()), styles.money);
        }
        totalRow(sheet.createRow(r), styles, r, 1, 3);
        autosize(sheet, 4);
    }

    private static void invoiceSheet(Workbook workbook, Styles styles, List<RevenueInvoice> invoices) {
        Sheet sheet = workbook.createSheet(SHEET_INVOICES);
        header(sheet.createRow(0), styles, "STT", "Mã hoá đơn", "Kênh", "Khách hàng", "Ngày đặt", "Ngày hoàn thành",
                "Tiền hàng", "Giảm giá", "Phí ship", "Tổng tiền");
        int r = 1;
        for (RevenueInvoice invoice : invoices) {
            Row row = sheet.createRow(r);
            number(row, 0, r, styles.center);
            text(row, 1, invoice.invoiceCode(), styles.text);
            text(row, 2, "pos".equals(invoice.channel()) ? "Tại quầy" : "Online", styles.center);
            text(row, 3, invoice.customerName() == null ? "" : invoice.customerName(), styles.text);
            text(row, 4, invoice.createdAt().format(DATE_TIME), styles.center);
            text(row, 5, invoice.completedAt().format(DATE_TIME), styles.center);
            money(row, 6, invoice.subtotal(), styles.money);
            money(row, 7, invoice.discount(), styles.money);
            money(row, 8, invoice.shippingFee(), styles.money);
            money(row, 9, invoice.grandTotal(), styles.money);
            r++;
        }
        totalRow(sheet.createRow(r), styles, r, 6, 9);
        autosize(sheet, 10);
    }

    private static void productSheet(Workbook workbook, Styles styles, List<TopProduct> products) {
        Sheet sheet = workbook.createSheet(SHEET_PRODUCTS);
        header(sheet.createRow(0), styles, "STT", "Mã sản phẩm", "Tên sản phẩm", "Số lượng bán", "Tiền hàng (trước giảm giá)");
        int r = 1;
        for (TopProduct product : products) {
            Row row = sheet.createRow(r);
            number(row, 0, r, styles.center);
            text(row, 1, product.productCode(), styles.center);
            text(row, 2, product.productName(), styles.text);
            number(row, 3, product.quantity(), styles.center);
            money(row, 4, product.revenue(), styles.money);
            r++;
        }
        autosize(sheet, 5);
    }

    // ---------------------------------------------------------------- cells

    private static void header(Row row, Styles styles, String... titles) {
        for (int i = 0; i < titles.length; i++) {
            text(row, i, titles[i], styles.header);
        }
    }

    /** previous null: a one-value row (no "Kỳ trước" cell). */
    private static void moneyRow(Row row, Styles styles, String label, BigDecimal current, BigDecimal previous) {
        text(row, 0, label, styles.text);
        money(row, 1, current, styles.money);
        if (previous != null) {
            money(row, 2, previous, styles.money);
        }
    }

    private static void countRow(Row row, Styles styles, String label, long current, Long previous) {
        text(row, 0, label, styles.text);
        number(row, 1, current, styles.center);
        if (previous != null) {
            number(row, 2, previous, styles.center);
        }
    }

    /** "Tổng cộng" with a SUM formula per money column, so the total stays right when rows are filtered or edited. */
    private static void totalRow(Row row, Styles styles, int lastDataRow, int firstColumn, int lastColumn) {
        text(row, 0, "Tổng cộng", styles.total);
        for (int c = firstColumn; c <= lastColumn; c++) {
            Cell cell = row.createCell(c);
            if (lastDataRow > 1) {
                String column = org.apache.poi.ss.util.CellReference.convertNumToColString(c);
                cell.setCellFormula("SUM(" + column + "2:" + column + lastDataRow + ")");
            } else {
                cell.setCellValue(0);
            }
            cell.setCellStyle(styles.totalMoney);
        }
    }

    private static void text(Row row, int column, String value, CellStyle style) {
        Cell cell = row.createCell(column);
        cell.setCellValue(value);
        cell.setCellStyle(style);
    }

    private static void number(Row row, int column, long value, CellStyle style) {
        Cell cell = row.createCell(column);
        cell.setCellValue(value);
        cell.setCellStyle(style);
    }

    private static void money(Row row, int column, BigDecimal value, CellStyle style) {
        Cell cell = row.createCell(column);
        cell.setCellValue(value == null ? 0 : value.doubleValue());
        cell.setCellStyle(style);
    }

    private static void autosize(Sheet sheet, int columns) {
        for (int c = 0; c < columns; c++) {
            sheet.autoSizeColumn(c);
            sheet.setColumnWidth(c, Math.min(sheet.getColumnWidth(c) + 768, 60 * 256));
        }
    }

    /** One workbook's cell styles (a workbook limits how many it may hold, so they are made once). */
    private static final class Styles {
        final CellStyle title, header, text, center, money, total, totalMoney;

        Styles(Workbook workbook) {
            Font bold = workbook.createFont();
            bold.setBold(true);
            Font big = workbook.createFont();
            big.setBold(true);
            big.setFontHeightInPoints((short) 14);
            short moneyFormat = workbook.createDataFormat().getFormat("#,##0 \"₫\"");

            title = workbook.createCellStyle();
            title.setFont(big);
            header = bordered(workbook);
            header.setFont(bold);
            header.setAlignment(HorizontalAlignment.CENTER);
            header.setFillForegroundColor(IndexedColors.GREY_25_PERCENT.getIndex());
            header.setFillPattern(FillPatternType.SOLID_FOREGROUND);
            text = bordered(workbook);
            center = bordered(workbook);
            center.setAlignment(HorizontalAlignment.CENTER);
            money = bordered(workbook);
            money.setDataFormat(moneyFormat);
            total = bordered(workbook);
            total.setFont(bold);
            totalMoney = bordered(workbook);
            totalMoney.setFont(bold);
            totalMoney.setDataFormat(moneyFormat);
        }

        private static CellStyle bordered(Workbook workbook) {
            CellStyle style = workbook.createCellStyle();
            style.setBorderTop(BorderStyle.THIN);
            style.setBorderBottom(BorderStyle.THIN);
            style.setBorderLeft(BorderStyle.THIN);
            style.setBorderRight(BorderStyle.THIN);
            return style;
        }
    }
}
