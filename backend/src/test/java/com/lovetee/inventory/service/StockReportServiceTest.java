package com.lovetee.inventory.service;

import com.lovetee.account.service.AccountDirectory;
import com.lovetee.category.CategoryTree;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.inventory.dto.StockDtos.ReportFile;
import com.lovetee.inventory.dto.StockDtos.ReportRow;
import com.lovetee.inventory.dto.StockDtos.ReportTotals;
import com.lovetee.inventory.dto.StockDtos.StockReport;
import com.lovetee.inventory.repository.StockHistoryQuery;
import com.lovetee.inventory.repository.StockQuery;
import com.lovetee.inventory.repository.StockReportQuery;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.staff.StaffAccessService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.*;

/** The "Xuất nhập tồn" report: default period, range check, totals of the whole report, the download limit. */
class StockReportServiceTest {

    private static final AuthenticatedUser STAFF = new AuthenticatedUser(3, "pos1@lovetee.com", "staff", null);
    private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");

    private final StaffAccessService access = mock(StaffAccessService.class);
    private final StockReportQuery reportQuery = mock(StockReportQuery.class);
    private final CategoryTree categoryTree = mock(CategoryTree.class);
    private StockQueryService service;

    @BeforeEach
    void setUp() {
        Clock clock = Clock.fixed(LocalDate.of(2026, 10, 30).atTime(10, 0).atZone(VN).toInstant(), VN);
        service = new StockQueryService(access, mock(StockQuery.class), mock(StockHistoryQuery.class),
                mock(AccountDirectory.class), categoryTree, reportQuery, clock);
        when(reportQuery.totals(any())).thenReturn(new ReportTotals(2, 10, 5, 1, 4, 2, -1, 9));
        when(reportQuery.search(any(), anyInt(), anyInt())).thenReturn(List.of(
                new ReportRow(1, 1L, "SP000001", "Áo", "SKU-1", "M", "Trắng", 4, 3, 0, 2, 0, 0, 5),
                new ReportRow(2, 1L, "SP000001", "Áo", "SKU-2", "L", "Đen", 6, 2, 1, 2, 2, -1, 4)));
    }

    @Test
    void withoutDatesTheReportIsThisMonthUntilToday() {
        StockReport report = service.report(STAFF, null, null, null, null, false, 0, 10);

        assertThat(report.fromDate()).isEqualTo(LocalDate.of(2026, 10, 1));
        assertThat(report.toDate()).isEqualTo(LocalDate.of(2026, 10, 30));
        ArgumentCaptor<StockReportQuery.Criteria> criteria = ArgumentCaptor.forClass(StockReportQuery.Criteria.class);
        verify(reportQuery).search(criteria.capture(), eq(0), eq(10));
        assertThat(criteria.getValue().includeEmpty()).isFalse();
    }

    @Test
    void aStartDateAloneEndsToday() {
        StockReport report = service.report(STAFF, LocalDate.of(2026, 9, 15), null, null, null, false, 0, 10);
        assertThat(report.fromDate()).isEqualTo(LocalDate.of(2026, 9, 15));
        assertThat(report.toDate()).isEqualTo(LocalDate.of(2026, 10, 30));
    }

    @Test
    void anEndDateBeforeTheStartDateIsRefused() {
        assertThatThrownBy(() -> service.report(STAFF, LocalDate.of(2026, 10, 30), LocalDate.of(2026, 10, 1), null, null, false, 0, 10))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("Ngày kết thúc");
        verifyNoInteractions(reportQuery);
    }

    @Test
    void thePageCarriesTheTotalsOfTheWholeReport() {
        StockReport report = service.report(STAFF, null, null, null, null, true, 0, 1);

        assertThat(report.totals().skuCount()).isEqualTo(2);
        assertThat(report.page().getTotalItems()).isEqualTo(2);
        assertThat(report.totals().opening() + report.totals().received() + report.totals().returned()
                - report.totals().sold() - report.totals().otherOut() + report.totals().adjustment())
                .isEqualTo(report.totals().closing());
    }

    @Test
    void theFileIsNamedAfterThePeriodAndHoldsTheRowsAndTheTotals() {
        ReportFile file = service.reportFile(STAFF, LocalDate.of(2026, 10, 1), LocalDate.of(2026, 10, 30), null, null, false);

        assertThat(file.fileName()).isEqualTo("xuat-nhap-ton_2026-10-01_2026-10-30.csv");
        String text = new String(file.content(), java.nio.charset.StandardCharsets.UTF_8);
        assertThat(text).contains("SKU-1").contains("SKU-2").contains("Tổng cộng;2 SKU");
    }

    @Test
    void aReportOverTheLimitIsNotDownloadedAndAsksForAFilter() {
        when(reportQuery.totals(any())).thenReturn(new ReportTotals(StockQueryService.MAX_EXPORT_ROWS + 1L, 0, 0, 0, 0, 0, 0, 0));

        assertThatThrownBy(() -> service.reportFile(STAFF, null, null, null, null, false))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("lọc");
        verify(reportQuery, never()).search(any(), anyInt(), anyInt());
    }
}
