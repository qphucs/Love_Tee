package com.lovetee.shipping;

import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Function;

/**
 * Small in-memory cache with a time to live (no external dependency). Used for geocoding results and routes: the same
 * address is not geocoded again on every checkout preview, and a provider outage is not cached.
 */
public final class TtlCache<K, V> {

    private record Entry<V>(V value, long expiresAtMillis) {
    }

    private final long ttlMillis;
    private final int maxEntries;
    private final ConcurrentHashMap<K, Entry<V>> entries = new ConcurrentHashMap<>();

    public TtlCache(long ttlMillis, int maxEntries) {
        this.ttlMillis = Math.max(ttlMillis, 0);
        this.maxEntries = Math.max(maxEntries, 1);
    }

    /** Cached value of key while fresh, otherwise loaded now; a null loaded value is not cached. */
    public V get(K key, Function<K, V> loader) {
        long now = System.currentTimeMillis();
        Entry<V> entry = entries.get(key);
        if (entry != null && entry.expiresAtMillis() > now) {
            return entry.value();
        }
        V value = loader.apply(key);
        if (value == null) {
            entries.remove(key);
            return null;
        }
        if (entries.size() >= maxEntries) {
            evictExpired(now);
        }
        entries.put(key, new Entry<>(value, now + ttlMillis));
        return value;
    }

    public void clear() {
        entries.clear();
    }

    int size() {
        return entries.size();
    }

    private void evictExpired(long now) {
        entries.entrySet().removeIf(entry -> entry.getValue().expiresAtMillis() <= now);
        if (entries.size() >= maxEntries) {
            entries.clear();
        }
    }
}
