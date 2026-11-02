package com.lovetee.dashboard;

import com.lovetee.checkout.entity.InvoiceStatus;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.dashboard.DashboardDtos.CoupleRevenue;
import com.lovetee.dashboard.DashboardDtos.CounterReturns;
import com.lovetee.dashboard.DashboardDtos.ExcelReport;
import com.lovetee.dashboard.DashboardDtos.NetRevenue;
import com.lovetee.dashboard.DashboardDtos.Overview;
import com.lovetee.dashboard.DashboardDtos.RevenueInvoice;
import com.lovetee.dashboard.DashboardDtos.RevenuePoint;
import com.lovetee.dashboard.DashboardDtos.StatusCount;
import com.lovetee.dashboard.DashboardDtos.TopProduct;
import org.apache.poi.ss.usermodel.FormulaEvaluator;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

/** Revenue dashboard: periods, comparison with the period before, chart filled with 0, every order status listed. */
class DashboardServiceTest {

    private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final LocalDate TODAY = LocalDate.of(2026, 10, 30);

    private DashboardQuery query;
    private DashboardService service;

    @BeforeEach
    void setUp() {
        query = mock(DashboardQuery.class);
        Clock clock = Clock.fixed(TODAY.atTime(15, 0).atZone(VN).toInstant(), VN);
        service = new DashboardService(query, new DashboardExcelExporter(), clock);
    }

    private static LocalDateTime day(int year, int month, int day) {
        return LocalDate.of(year, month, day).atStartOfDay();
    }

    @Test
    void sevenDaysByDefaultTodayIncludedAndComparedWithTheSevenDaysBefore() {
        when(query.revenue(day(2026, 10, 24), day(2026, 10, 31))).thenReturn(BigDecimal.valueOf(930_000));
        when(query.revenue(day(2026, 10, 17), day(2026, 10, 24))).thenReturn(BigDecimal.valueOf(500_000));
        when(query.orders(day(2026, 10, 24), day(2026, 10, 31))).thenReturn(2L);

        Overview overview = service.overview(null);

        assertThat(overview.range()).isEqualTo("7d");
        assertThat(overview.from()).isEqualTo(LocalDate.of(2026, 10, 24));
        assertThat(overview.to()).isEqualTo(TODAY);
        assertThat(overview.kpis().revenue()).isEqualByComparingTo("930000");
        assertThat(overview.kpis().previousRevenue()).isEqualByComparingTo("500000");
        assertThat(overview.kpis().orders()).isEqualTo(2);
        verify(query).revenueByPeriod(day(2026, 10, 24), day(2026, 10, 31), false);
    }

    @Test
    void thirtyDaysComparesWithTheThirtyDaysBefore() {
        Overview overview = service.overview("30d");

        assertThat(overview.from()).isEqualTo(LocalDate.of(2026, 10, 1));
        assertThat(overview.revenue()).hasSize(30);
        verify(query).revenue(day(2026, 10, 1), day(2026, 10, 31));
        verify(query).revenue(day(2026, 9, 1), day(2026, 10, 1));
    }

    @Test
    void twelveMonthsStartsOnTheFirstOfTheMonthAndComparesWithTheTwelveMonthsBefore() {
        Overview overview = service.overview("12m");

        assertThat(overview.from()).isEqualTo(LocalDate.of(2025, 11, 1));
        assertThat(overview.revenue()).extracting(RevenuePoint::label)
                .hasSize(12).startsWith("11/2025").endsWith("10/2026");
        verify(query).revenue(day(2025, 11, 1), day(2026, 10, 31));
        verify(query).revenue(day(2024, 11, 1), day(2025, 11, 1));
        verify(query).revenueByPeriod(day(2025, 11, 1), day(2026, 10, 31), true);
    }

    @Test
    void chartHasEveryDayWithOnlineAndCounterSeparatedAndZeroWhenNothingWasSold() {
        when(query.revenueByPeriod(day(2026, 10, 24), day(2026, 10, 31), false)).thenReturn(Map.of(
                LocalDate.of(2026, 10, 29), new BigDecimal[]{BigDecimal.valueOf(480_000), BigDecimal.valueOf(450_000)}));

        var points = service.overview("7d").revenue();

        assertThat(points).extracting(RevenuePoint::label)
                .containsExactly("24/10", "25/10", "26/10", "27/10", "28/10", "29/10", "30/10");
        RevenuePoint sold = points.get(5);
        assertThat(sold.online()).isEqualByComparingTo("480000");
        assertThat(sold.pos()).isEqualByComparingTo("450000");
        assertThat(points.get(0).online()).isEqualByComparingTo("0");
        assertThat(points.get(0).pos()).isEqualByComparingTo("0");
    }

    @Test
    void rangeIsTrimmedAndCaseInsensitiveAndAnythingElseIsRefused() {
        assertThat(service.overview(" 30D ").range()).isEqualTo("30d");
        assertThatThrownBy(() -> service.overview("1y")).isInstanceOf(BadRequestException.class);
    }

    @Test
    void excelReportHasFourSheetsAndItsInvoicesAddUpToTheRevenue() throws Exception {
        LocalDateTime from = day(2026, 10, 24), to = day(2026, 10, 31);
        when(query.revenue(from, to)).thenReturn(BigDecimal.valueOf(930_000));
        when(query.revenueByPeriod(from, to, false)).thenReturn(Map.of(
                LocalDate.of(2026, 10, 29), new BigDecimal[]{BigDecimal.valueOf(480_000), BigDecimal.valueOf(450_000)}));
        when(query.revenueInvoices(from, to)).thenReturn(List.of(
                new RevenueInvoice("INV-ONL-001", "online", "Quốc Anh", day(2026, 10, 27), day(2026, 10, 29),
                        BigDecimal.valueOf(500_000), BigDecimal.valueOf(50_000), BigDecimal.valueOf(30_000), BigDecimal.valueOf(480_000)),
                new RevenueInvoice("INV-POS-001", "pos", "Khách lẻ", day(2026, 10, 29), day(2026, 10, 29),
                        BigDecimal.valueOf(450_000), BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.valueOf(450_000))));
        when(query.topProducts(from, to, DashboardService.EXPORT_PRODUCTS)).thenReturn(List.of(
                new TopProduct(1L, "SP000001", "Áo Thun Tình Yêu", 2, BigDecimal.valueOf(500_000))));

        ExcelReport report = service.exportExcel("7d");

        assertThat(report.fileName()).isEqualTo("bao-cao-doanh-thu-2026-10-24-den-2026-10-30.xlsx");
        try (Workbook workbook = new XSSFWorkbook(new ByteArrayInputStream(report.content()))) {
            assertThat(workbook.getNumberOfSheets()).isEqualTo(4);
            FormulaEvaluator evaluator = workbook.getCreationHelper().createFormulaEvaluator();

            Sheet invoices = workbook.getSheet(DashboardExcelExporter.SHEET_INVOICES);
            assertThat(invoices.getRow(1).getCell(1).getStringCellValue()).isEqualTo("INV-ONL-001");
            Row total = invoices.getRow(3);
            assertThat(total.getCell(0).getStringCellValue()).isEqualTo("Tổng cộng");
            assertThat(evaluator.evaluate(total.getCell(9)).getNumberValue()).as("sum of the invoices = revenue").isEqualTo(930_000);

            Sheet revenue = workbook.getSheet(DashboardExcelExporter.SHEET_REVENUE);
            assertThat(revenue.getLastRowNum()).as("7 days + total").isEqualTo(8);
            assertThat(evaluator.evaluate(revenue.getRow(8).getCell(3)).getNumberValue()).isEqualTo(930_000);

            Sheet overview = workbook.getSheet(DashboardExcelExporter.SHEET_OVERVIEW);
            assertThat(overview.getRow(4).getCell(1).getNumericCellValue()).isEqualTo(930_000);
            assertThat(overview.getRow(7).getCell(1).getNumericCellValue()).as("average per invoice").isEqualTo(465_000);
            assertThat(overview.getRow(16).getCell(0).getStringCellValue()).startsWith("− Khách trả hàng tại quầy");
            assertThat(overview.getRow(17).getCell(0).getStringCellValue()).isEqualTo("= Doanh thu thuần");
            assertThat(overview.getRow(22).getCell(0).getStringCellValue()).isEqualTo("Lượt dùng voucher Love Day");

            assertThat(workbook.getSheet(DashboardExcelExporter.SHEET_PRODUCTS).getRow(1).getCell(2).getStringCellValue())
                    .isEqualTo("Áo Thun Tình Yêu");
        }
    }

    @Test
    void excelReportOfAnEmptyPeriodStillOpens() throws Exception {
        ExcelReport report = service.exportExcel("30d");

        try (Workbook workbook = new XSSFWorkbook(new ByteArrayInputStream(report.content()))) {
            Sheet invoices = workbook.getSheet(DashboardExcelExporter.SHEET_INVOICES);
            assertThat(invoices.getRow(1).getCell(0).getStringCellValue()).isEqualTo("Tổng cộng");
            assertThat(invoices.getRow(1).getCell(9).getNumericCellValue()).isZero();
        }
    }

    @Test
    void netRevenueIsGrossMinusDiscountsMinusRefunds() {
        NetRevenue net = NetRevenue.of(BigDecimal.valueOf(1_500_000), BigDecimal.valueOf(60_000),
                BigDecimal.valueOf(100_000), BigDecimal.valueOf(480_000), 1);

        assertThat(net.gross()).isEqualByComparingTo("1560000");
        assertThat(net.net()).isEqualByComparingTo("980000");
    }

    @Test
    void overviewCarriesNetAndCoupleRevenueAndZerosWhenTheQueryHasNone() {
        LocalDateTime from = day(2026, 10, 24), to = day(2026, 10, 31);
        when(query.netRevenue(from, to)).thenReturn(NetRevenue.of(BigDecimal.valueOf(500_000), BigDecimal.valueOf(30_000),
                BigDecimal.valueOf(50_000), BigDecimal.ZERO, 0));
        when(query.coupleRevenue(from, to)).thenReturn(new CoupleRevenue(BigDecimal.valueOf(480_000), 1, 1, BigDecimal.valueOf(50_000)));

        Overview overview = service.overview("7d");
        assertThat(overview.netRevenue().net()).isEqualByComparingTo("480000");
        assertThat(overview.coupleRevenue().loveDayVoucherUses()).isEqualTo(1);

        Overview empty = service.overview("30d");
        assertThat(empty.netRevenue()).isEqualTo(NetRevenue.EMPTY);
        assertThat(empty.coupleRevenue()).isEqualTo(CoupleRevenue.EMPTY);
    }

    @Test
    void counterReturnsComeOffTheRevenueAndTheNetOfThePeriodTheyCameBackIn() {
        LocalDateTime from = day(2026, 10, 24), to = day(2026, 10, 31), previous = day(2026, 10, 17);
        when(query.revenue(from, to)).thenReturn(BigDecimal.valueOf(930_000));
        when(query.revenue(previous, from)).thenReturn(BigDecimal.valueOf(500_000));
        when(query.netRevenue(from, to)).thenReturn(NetRevenue.of(BigDecimal.valueOf(950_000), BigDecimal.ZERO,
                BigDecimal.valueOf(20_000), BigDecimal.ZERO, 0));
        when(query.counterReturns(from, to)).thenReturn(new CounterReturns(BigDecimal.valueOf(150_000), 2));
        when(query.counterReturns(previous, from)).thenReturn(new CounterReturns(BigDecimal.valueOf(50_000), 1));

        Overview overview = service.overview("7d");

        assertThat(overview.kpis().revenue()).isEqualByComparingTo("780000");
        assertThat(overview.kpis().previousRevenue()).isEqualByComparingTo("450000");
        assertThat(overview.netRevenue().returns()).isEqualByComparingTo("150000");
        assertThat(overview.netRevenue().returnCount()).isEqualTo(2);
        assertThat(overview.netRevenue().net()).as("net = revenue KPI").isEqualByComparingTo("780000");
    }

    @Test
    void everyOnlineOrderStatusIsListedWithZeroWhenItHasNoOrder() {
        when(query.onlineOrdersByStatus()).thenReturn(Map.of("completed", 1L));

        var byStatus = service.overview("7d").onlineOrdersByStatus();

        assertThat(byStatus).hasSize(InvoiceStatus.values().length);
        assertThat(byStatus).filteredOn(count -> count.status().equals("completed"))
                .extracting(StatusCount::count).containsExactly(1L);
        assertThat(byStatus).filteredOn(count -> !count.status().equals("completed"))
                .extracting(StatusCount::count).containsOnly(0L);
    }
}
