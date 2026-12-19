package com.lovetee.pos.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.pos.dto.PosShiftDtos.CashMovementRequest;
import com.lovetee.pos.dto.PosShiftDtos.CloseShiftRequest;
import com.lovetee.pos.dto.PosShiftDtos.OpenShiftRequest;
import com.lovetee.pos.dto.PosShiftDtos.ShiftView;
import com.lovetee.pos.entity.PosCashMovement;
import com.lovetee.pos.entity.PosShift;
import com.lovetee.pos.repository.PosCashMovementRepository;
import com.lovetee.pos.repository.PosReturnRepository;
import com.lovetee.pos.repository.PosShiftRepository;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.staff.StaffAccessService;
import com.lovetee.staff.StaffAccessService.StaffMember;
import com.lovetee.staff.StaffProfileRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Mở ca / đóng ca: what the drawer must hold, and who may close a shift. */
class PosShiftServiceTest {

    private static final AuthenticatedUser STAFF = new AuthenticatedUser(20, "pos1@lovetee.com", "staff", null);
    private static final AuthenticatedUser OTHER = new AuthenticatedUser(21, "pos2@lovetee.com", "staff", null);
    private static final AuthenticatedUser ADMIN = new AuthenticatedUser(1, "admin@lovetee.com", "admin", null);
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final PosShiftRepository shiftRepository = mock(PosShiftRepository.class);
    private final PosReturnRepository returnRepository = mock(PosReturnRepository.class);
    private final PosCashMovementRepository movements = mock(PosCashMovementRepository.class);
    private final StaffAccessService access = mock(StaffAccessService.class);
    private final com.lovetee.schedule.WorkScheduleService schedules = mock(com.lovetee.schedule.WorkScheduleService.class);
    private PosShiftService service;
    private PosShift shift;

    @BeforeEach
    void setUp() {
        service = new PosShiftService(shiftRepository, returnRepository, movements, access, mock(StaffProfileRepository.class), schedules,
                Clock.fixed(Instant.parse("2026-11-28T10:00:00Z"), ZONE));
        StaffMember seller = new StaffMember(20, "staff", 5, "Lê Thu Ngân");
        when(access.sellerOf(STAFF)).thenReturn(seller);
        when(access.memberOf(STAFF)).thenReturn(seller);
        when(access.memberOf(OTHER)).thenReturn(new StaffMember(21, "staff", 6, "Trần Bán"));
        when(access.memberOf(ADMIN)).thenReturn(new StaffMember(1, "admin", 1, "Quản trị"));
        when(access.sellerOf(ADMIN)).thenReturn(new StaffMember(1, "admin", 1, "Quản trị"));
        when(schedules.requireOpenable(5)).thenReturn(com.lovetee.schedule.WorkSchedule.builder().scheduleId(3).build());

        // opened with 500.000; cash sales 1.200.000 (+ 300.000 transfer, + 100.000 paid by goods given back);
        // 150.000 cash given back for a return
        shift = PosShift.builder().shiftId(7).staffId(5).openedAt(LocalDateTime.of(2026, 11, 28, 8, 0))
                .initialCash(BigDecimal.valueOf(500_000)).build();
        when(shiftRepository.findForUpdate(7)).thenReturn(Optional.of(shift));
        when(shiftRepository.findOpenByStaffId(5)).thenReturn(Optional.of(shift));
        when(shiftRepository.paymentsByMethod(7)).thenReturn(List.of(
                new Object[]{"cash", BigDecimal.valueOf(1_200_000)},
                new Object[]{"bank_transfer", BigDecimal.valueOf(300_000)},
                new Object[]{"exchange", BigDecimal.valueOf(100_000)}));
        when(shiftRepository.salesOf(7)).thenReturn(List.<Object[]>of(new Object[]{4, BigDecimal.valueOf(1_600_000)}));
        when(returnRepository.cashRefundsOf(7)).thenReturn(BigDecimal.valueOf(150_000));
        when(returnRepository.returnedValueOf(7)).thenReturn(BigDecimal.valueOf(150_000));
    }

    private static CloseShiftRequest counted(long cash, String note) {
        CloseShiftRequest request = new CloseShiftRequest();
        request.setActualCash(BigDecimal.valueOf(cash));
        request.setNote(note);
        return request;
    }

    @Test
    void theDrawerMustHoldTheOpeningCashPlusCashSalesMinusCashRefunds() {
        ShiftView view = service.currentShift(STAFF);

        // 500.000 + 1.200.000 − 150.000: the transfer and the exchange never reach the drawer
        assertThat(view.expectedCash()).isEqualByComparingTo("1550000");
        assertThat(view.cashSales()).isEqualByComparingTo("1200000");
        assertThat(view.payments()).containsOnlyKeys("cash", "bank_transfer");
        assertThat(view.totalSales()).isEqualByComparingTo("1450000");
        assertThat(view.open()).isTrue();
    }

    private static CashMovementRequest movement(String type, long amount, String reason) {
        CashMovementRequest request = new CashMovementRequest();
        request.setType(type);
        request.setAmount(BigDecimal.valueOf(amount));
        request.setReason(reason);
        return request;
    }

    @Test
    void cashPutInAndTakenOutChangesWhatTheDrawerMustHold() {
        when(movements.totalOf(7, PosCashMovement.IN)).thenReturn(BigDecimal.valueOf(200_000));
        when(movements.totalOf(7, PosCashMovement.OUT)).thenReturn(BigDecimal.valueOf(50_000));

        ShiftView view = service.currentShift(STAFF);

        // 1.550.000 + 200.000 thu − 50.000 chi
        assertThat(view.cashIn()).isEqualByComparingTo("200000");
        assertThat(view.cashOut()).isEqualByComparingTo("50000");
        assertThat(view.expectedCash()).isEqualByComparingTo("1700000");
        service.closeShift(STAFF, 7, counted(1_700_000, null));
        assertThat(shift.getExpectedCash()).isEqualByComparingTo("1700000");
    }

    @Test
    void aMovementIsRecordedOnTheOpenShiftWithItsReason() {
        service.recordCashMovement(STAFF, movement("out", 30_000, "  Trả phí ship Grab "));

        verify(movements).save(argThat(saved -> saved.getShiftId() == 7 && "out".equals(saved.getMovementType())
                && saved.getAmount().compareTo(BigDecimal.valueOf(30_000)) == 0
                && "Trả phí ship Grab".equals(saved.getReason()) && saved.getCreatedBy() == 5
                && saved.getCreatedAt() != null));
    }

    @Test
    void takingOutMoreThanTheDrawerHoldsIsRefused() {
        assertThatThrownBy(() -> service.recordCashMovement(STAFF, movement("out", 1_600_000, "Mua kệ")))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("1.550.000");
        verify(movements, never()).save(any());
    }

    @Test
    void noMovementWithoutAnOpenShift() {
        when(shiftRepository.findOpenByStaffId(5)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.recordCashMovement(STAFF, movement("in", 100_000, "Thêm tiền lẻ")))
                .isInstanceOf(ConflictException.class).hasMessageContaining("ghi thu / chi");
    }

    @Test
    void aSellerSeesOnlyTheMovementsOfTheirOwnShifts() {
        when(shiftRepository.findById(7)).thenReturn(Optional.of(shift));
        when(movements.findByShiftIdOrderByCreatedAtAscMovementIdAsc(7)).thenReturn(List.of());

        assertThat(service.cashMovements(STAFF, 7)).isEmpty();
        assertThat(service.cashMovements(ADMIN, 7)).isEmpty();
        assertThatThrownBy(() -> service.cashMovements(OTHER, 7)).isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void theReportShiftIsVisibleToItsSellerAndTheAdminOnly() {
        when(shiftRepository.findById(7)).thenReturn(Optional.of(shift));

        assertThat(service.shift(STAFF, 7).expectedCash()).isEqualByComparingTo("1550000");
        assertThat(service.shift(ADMIN, 7).shiftId()).isEqualTo(7);
        assertThatThrownBy(() -> service.shift(OTHER, 7)).isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void aMatchingDrawerClosesWithoutNote() {
        ShiftView closed = service.closeShift(STAFF, 7, counted(1_550_000, " "));

        assertThat(closed.open()).isFalse();
        assertThat(closed.difference()).isEqualByComparingTo("0");
        assertThat(shift.getExpectedCash()).isEqualByComparingTo("1550000");
        assertThat(shift.getActualCash()).isEqualByComparingTo("1550000");
        assertThat(shift.getNote()).isNull();
        verify(shiftRepository).save(shift);
    }

    @Test
    void aShortDrawerNeedsAReason() {
        assertThatThrownBy(() -> service.closeShift(STAFF, 7, counted(1_500_000, null)))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("thiếu").hasMessageContaining("50.000");
        assertThat(shift.isOpen()).isTrue();

        ShiftView closed = service.closeShift(STAFF, 7, counted(1_500_000, "Thối nhầm cho khách"));
        assertThat(closed.difference()).isEqualByComparingTo("-50000");
        assertThat(shift.getNote()).isEqualTo("Thối nhầm cho khách");
    }

    @Test
    void aClosedShiftCannotBeClosedAgain() {
        shift.setClosedAt(LocalDateTime.of(2026, 11, 28, 17, 0));
        assertThatThrownBy(() -> service.closeShift(STAFF, 7, counted(1_550_000, null)))
                .isInstanceOf(ConflictException.class).hasMessageContaining("đã đóng");
    }

    @Test
    void aSellerCannotCloseSomebodyElsesShiftButTheAdminCan() {
        assertThatThrownBy(() -> service.closeShift(OTHER, 7, counted(1_550_000, null)))
                .isInstanceOf(ResourceNotFoundException.class);

        ShiftView closed = service.closeShift(ADMIN, 7, counted(1_550_000, null));
        assertThat(closed.open()).isFalse();
    }

    @Test
    void aSecondShiftWaitsForTheFirstToBeClosed() {
        OpenShiftRequest request = new OpenShiftRequest();
        request.setInitialCash(BigDecimal.valueOf(300_000));

        assertThatThrownBy(() -> service.openShift(STAFF, request))
                .isInstanceOf(ConflictException.class).hasMessageContaining("chưa đóng");
        verify(shiftRepository, never()).saveAndFlush(any());
    }

    @Test
    void openingRecordsTheCashInTheDrawer() {
        when(shiftRepository.findOpenByStaffId(5)).thenReturn(Optional.empty());
        // a new shift: nothing sold, nothing given back yet (the SQL sums are 0)
        when(shiftRepository.salesOf(8)).thenReturn(List.<Object[]>of(new Object[]{0, BigDecimal.ZERO}));
        when(returnRepository.cashRefundsOf(8)).thenReturn(BigDecimal.ZERO);
        when(returnRepository.returnedValueOf(8)).thenReturn(BigDecimal.ZERO);
        when(shiftRepository.saveAndFlush(any(PosShift.class))).thenAnswer(call -> {
            PosShift saved = call.getArgument(0);
            saved.setShiftId(8);
            return saved;
        });
        OpenShiftRequest request = new OpenShiftRequest();
        request.setInitialCash(BigDecimal.valueOf(300_000));

        ShiftView opened = service.openShift(STAFF, request);

        assertThat(opened.shiftId()).isEqualTo(8);
        assertThat(opened.initialCash()).isEqualByComparingTo("300000");
        assertThat(opened.openedAt()).isEqualTo(LocalDateTime.of(2026, 11, 28, 17, 0));
        assertThat(opened.expectedCash()).isEqualByComparingTo("300000");
        verify(shiftRepository).saveAndFlush(argThat(saved -> Integer.valueOf(3).equals(saved.getScheduleId())));
    }

    @Test
    void aSellerOpensOnlyWithinAnApprovedShiftOfTheSchedule() {
        when(shiftRepository.findOpenByStaffId(5)).thenReturn(Optional.empty());
        when(schedules.requireOpenable(5)).thenThrow(new ConflictException("Hôm nay bạn không có ca làm đã duyệt"));
        OpenShiftRequest request = new OpenShiftRequest();
        request.setInitialCash(BigDecimal.valueOf(300_000));

        assertThatThrownBy(() -> service.openShift(STAFF, request))
                .isInstanceOf(ConflictException.class).hasMessageContaining("không có ca làm");
        verify(shiftRepository, never()).saveAndFlush(any());
    }

    @Test
    void theAdminOpensWithoutASchedule() {
        when(shiftRepository.findOpenByStaffId(1)).thenReturn(Optional.empty());
        when(shiftRepository.salesOf(9)).thenReturn(List.<Object[]>of(new Object[]{0, BigDecimal.ZERO}));
        when(returnRepository.cashRefundsOf(9)).thenReturn(BigDecimal.ZERO);
        when(returnRepository.returnedValueOf(9)).thenReturn(BigDecimal.ZERO);
        when(shiftRepository.saveAndFlush(any(PosShift.class))).thenAnswer(call -> {
            PosShift saved = call.getArgument(0);
            saved.setShiftId(9);
            return saved;
        });
        OpenShiftRequest request = new OpenShiftRequest();
        request.setInitialCash(BigDecimal.ZERO);

        assertThat(service.openShift(ADMIN, request).shiftId()).isEqualTo(9);
        verifyNoInteractions(schedules);
    }

    @Test
    void sellingNeedsAnOpenShift() {
        when(shiftRepository.findOpenByStaffId(6)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.requireOpenShift(6, "bán hàng"))
                .isInstanceOf(ConflictException.class).hasMessage("Chưa mở ca: hãy mở ca trước khi bán hàng");

        assertThat(service.requireOpenShift(5, "bán hàng").getShiftId()).isEqualTo(7);
    }
}
