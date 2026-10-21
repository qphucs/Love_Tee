package com.lovetee.couple.service;

import com.lovetee.common.exception.TooManyRequestsException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * At most 20 ID LoveTee lookups (and invitations) per account in any hour, so IDs cannot be tried one after another.
 * Kept in memory (one backend instance); a restart clears the counters.
 */
@Component
@RequiredArgsConstructor
public class CoupleLookupLimiter {

    public static final int MAX_PER_HOUR = 20;
    private static final Duration WINDOW = Duration.ofHours(1);

    private final Clock clock;
    private final Map<Long, Deque<Instant>> attempts = new ConcurrentHashMap<>();

    /** Records one attempt; 429 when the account already used its 20 of the last hour. Returns the attempts left. */
    public int acquire(Long customerId) {
        Instant now = clock.instant();
        Deque<Instant> mine = attempts.computeIfAbsent(customerId, id -> new ArrayDeque<>());
        synchronized (mine) {
            while (!mine.isEmpty() && !mine.peekFirst().isAfter(now.minus(WINDOW))) {
                mine.pollFirst();
            }
            if (mine.size() >= MAX_PER_HOUR) {
                long minutes = Math.max(1, Duration.between(now, mine.peekFirst().plus(WINDOW)).toMinutes() + 1);
                throw new TooManyRequestsException("Bạn đã tra cứu ID LoveTee " + MAX_PER_HOUR
                        + " lần trong 1 giờ. Vui lòng thử lại sau khoảng " + minutes + " phút.");
            }
            mine.addLast(now);
            return MAX_PER_HOUR - mine.size();
        }
    }
}
