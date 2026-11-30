package com.lovetee.pos.service;

import com.lovetee.pos.entity.PosShift;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** Tests of selling and returns: the seller has an open shift (#7). */
final class PosShiftTestSupport {

    static final int SHIFT_ID = 7;

    private PosShiftTestSupport() {
    }

    static PosShiftService openShift() {
        PosShiftService shifts = mock(PosShiftService.class);
        when(shifts.requireOpenShift(any(), anyString())).thenReturn(PosShift.builder().shiftId(SHIFT_ID).staffId(5)
                .openedAt(LocalDateTime.of(2026, 11, 1, 8, 0)).initialCash(BigDecimal.valueOf(500_000)).build());
        return shifts;
    }
}
