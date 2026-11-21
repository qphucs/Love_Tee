package com.lovetee.wallet.service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;

/** A shop clock the test moves forward (top-up expiry, daily limits). */
public class MutableClock extends Clock {

    private Instant now;
    private final ZoneId zone;

    public MutableClock(LocalDateTime start, ZoneId zone) {
        this.now = start.atZone(zone).toInstant();
        this.zone = zone;
    }

    public void advance(Duration duration) {
        now = now.plus(duration);
    }

    @Override
    public ZoneId getZone() {
        return zone;
    }

    @Override
    public Clock withZone(ZoneId zone) {
        return new MutableClock(LocalDateTime.ofInstant(now, zone), zone);
    }

    @Override
    public Instant instant() {
        return now;
    }
}
