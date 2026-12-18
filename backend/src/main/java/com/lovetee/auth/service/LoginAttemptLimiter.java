package com.lovetee.auth.service;

import com.lovetee.common.exception.TooManyRequestsException;
import com.lovetee.common.exception.UnauthorizedException;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Supplier;

/**
 * Slows down password guessing: at most 5 wrong logins per email and 20 per IP in any 15 minutes (counted apart).
 * Only a wrong password or an unknown email counts, so the limit never tells which emails exist. A good login clears
 * the email's counter. Kept in memory (one backend instance); a restart clears the counters.
 */
@Component
public class LoginAttemptLimiter {

    public static final int MAX_FAILURES_PER_EMAIL = 5;
    public static final int MAX_FAILURES_PER_IP = 20;
    private static final Duration WINDOW = Duration.ofMinutes(15);
    private static final Duration SWEEP_EVERY = Duration.ofMinutes(1);

    private final Clock clock;
    private final boolean trustForwardedFor;
    private final Map<String, Deque<Instant>> byEmail = new ConcurrentHashMap<>();
    private final Map<String, Deque<Instant>> byIp = new ConcurrentHashMap<>();
    private final AtomicReference<Instant> lastSweep;

    public LoginAttemptLimiter(Clock clock,
                               @Value("${lovetee.security.trust-forwarded-for:false}") boolean trustForwardedFor) {
        this.clock = clock;
        this.trustForwardedFor = trustForwardedFor;
        this.lastSweep = new AtomicReference<>(clock.instant());
    }

    /**
     * Runs a login under the limit: 429 before the password is looked at when the email or the IP is over its limit;
     * a 401 from the login counts as a failure, a normal return clears the email's counter.
     */
    public <T> T attempt(String email, HttpServletRequest request, Supplier<T> login) {
        String emailKey = normalize(email);
        String ip = clientIp(request);
        checkAllowed(emailKey, ip);
        try {
            T result = login.get();
            byEmail.remove(emailKey);
            return result;
        } catch (UnauthorizedException e) {
            recordFailure(emailKey, ip);
            throw e;
        }
    }

    /**
     * Only a proxy we run may say who the caller is, hence the opt-in; otherwise the socket address is used. The proxy
     * appends the address it saw to X-Forwarded-For, so the last entry is used: the first ones are whatever the client
     * sent itself and could be chosen freely to escape the limit.
     */
    public String clientIp(HttpServletRequest request) {
        if (trustForwardedFor) {
            String forwarded = request.getHeader("X-Forwarded-For");
            if (forwarded != null && !forwarded.isBlank()) {
                String[] hops = forwarded.split(",");
                return hops[hops.length - 1].trim();
            }
        }
        return request.getRemoteAddr();
    }

    private void checkAllowed(String emailKey, String ip) {
        Instant now = clock.instant();
        sweepIfDue(now);
        long waitEmail = secondsUntilFree(byEmail.get(emailKey), MAX_FAILURES_PER_EMAIL, now);
        long waitIp = secondsUntilFree(byIp.get(ip), MAX_FAILURES_PER_IP, now);
        long wait = Math.max(waitEmail, waitIp);
        if (wait > 0) {
            long minutes = Math.max(1, (wait + 59) / 60);
            throw new TooManyRequestsException("Bạn đã đăng nhập sai quá nhiều lần. Vui lòng thử lại sau khoảng "
                    + minutes + " phút.");
        }
    }

    private void recordFailure(String emailKey, String ip) {
        Instant now = clock.instant();
        add(byEmail, emailKey, now);
        add(byIp, ip, now);
    }

    private void add(Map<String, Deque<Instant>> counters, String key, Instant now) {
        Deque<Instant> mine = counters.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (mine) {
            prune(mine, now);
            mine.addLast(now);
        }
    }

    /** Seconds until the key may try again; 0 when it is under the limit. */
    private long secondsUntilFree(Deque<Instant> failures, int max, Instant now) {
        if (failures == null) {
            return 0;
        }
        synchronized (failures) {
            prune(failures, now);
            if (failures.size() < max) {
                return 0;
            }
            return Math.max(1, Duration.between(now, failures.peekFirst().plus(WINDOW)).toSeconds());
        }
    }

    private static void prune(Deque<Instant> failures, Instant now) {
        while (!failures.isEmpty() && !failures.peekFirst().isAfter(now.minus(WINDOW))) {
            failures.pollFirst();
        }
    }

    /** Drops the keys whose failures all expired, at most once a minute, so the maps cannot grow for ever. */
    private void sweepIfDue(Instant now) {
        Instant last = lastSweep.get();
        if (Duration.between(last, now).compareTo(SWEEP_EVERY) < 0 || !lastSweep.compareAndSet(last, now)) {
            return;
        }
        sweep(byEmail, now);
        sweep(byIp, now);
    }

    private void sweep(Map<String, Deque<Instant>> counters, Instant now) {
        counters.entrySet().removeIf(entry -> {
            Deque<Instant> failures = entry.getValue();
            synchronized (failures) {
                prune(failures, now);
                return failures.isEmpty();
            }
        });
    }

    private static String normalize(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }
}
