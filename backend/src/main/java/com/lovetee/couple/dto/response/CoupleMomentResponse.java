package com.lovetee.couple.dto.response;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * A couple of "Lịch kỷ niệm": their next moment (a Love Milestone or a whole year together) on momentDate, daysLeft
 * days from today (0 = today), and whether the shop already greeted them for it (greetedAt).
 */
public record CoupleMomentResponse(Integer coupleId, String coupleName, AdminCoupleMemberResponse owner,
                                   AdminCoupleMemberResponse partner, long loveDays, String momentName,
                                   int momentDays, long daysLeft, LocalDate momentDate, LocalDateTime greetedAt) {
}
