export const DRAFT_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes
export const MAX_DRAFT_TABS = 10;

export function createDraftTab(no = 1, now = Date.now()) {
  return {
    id: `${now}-${no}`,
    no,
    cart: [],
    customer: null,
    voucherCodes: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function hasTabContent(tab) {
  if (!tab || typeof tab !== 'object') return false;
  return Boolean(
    (Array.isArray(tab.cart) && tab.cart.length > 0) ||
      tab.customer ||
      (Array.isArray(tab.voucherCodes) && tab.voucherCodes.length > 0)
  );
}

export function normalizeDraftTab(tab, fallbackNo = 1, now = Date.now()) {
  const createdAt =
    typeof tab?.createdAt === 'number' && Number.isFinite(tab.createdAt)
      ? tab.createdAt
      : now;
  const updatedAt =
    typeof tab?.updatedAt === 'number' && Number.isFinite(tab.updatedAt)
      ? tab.updatedAt
      : createdAt;

  return {
    id: tab?.id || `${createdAt}-${tab?.no ?? fallbackNo}`,
    no: typeof tab?.no === 'number' && Number.isFinite(tab.no) ? tab.no : fallbackNo,
    cart: Array.isArray(tab?.cart) ? tab.cart : [],
    customer: tab?.customer || null,
    voucherCodes: Array.isArray(tab?.voucherCodes) ? tab.voucherCodes : [],
    createdAt,
    updatedAt,
  };
}

export function getTabLastUpdated(tab, fallbackNow = Date.now()) {
  if (typeof tab?.updatedAt === 'number' && Number.isFinite(tab.updatedAt)) {
    return tab.updatedAt;
  }
  if (typeof tab?.createdAt === 'number' && Number.isFinite(tab.createdAt)) {
    return tab.createdAt;
  }
  return fallbackNow;
}

export function getRemainingMs(tab, now = Date.now(), expiryMs = DRAFT_EXPIRY_MS) {
  const lastUpdated = getTabLastUpdated(tab, now);
  const elapsed = Math.max(0, now - lastUpdated);
  return Math.max(0, expiryMs - elapsed);
}

export function isDraftTabExpired(tab, now = Date.now(), expiryMs = DRAFT_EXPIRY_MS) {
  return getRemainingMs(tab, now, expiryMs) <= 0;
}

export function formatCountdown(ms) {
  const totalSeconds = Math.ceil(Math.max(0, Number(ms) || 0) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function pruneExpiredDraftTabs(
  tabs,
  activeId,
  now = Date.now(),
  expiryMs = DRAFT_EXPIRY_MS
) {
  const list = Array.isArray(tabs)
    ? tabs.map((tab, index) => normalizeDraftTab(tab, index + 1, now))
    : [];

  if (!list.length) {
    const fresh = createDraftTab(1, now);
    return {
      tabs: [fresh],
      activeId: fresh.id,
      removedTabs: [],
      notifiableRemovedTabs: [],
      activeWasRemoved: true,
    };
  }

  const oldActiveIndex = list.findIndex((tab) => tab.id === activeId);
  const removedTabs = [];
  const remaining = [];

  for (const tab of list) {
    if (isDraftTabExpired(tab, now, expiryMs)) {
      removedTabs.push(tab);
    } else {
      remaining.push(tab);
    }
  }

  const notifiableRemovedTabs = removedTabs.filter(
    (tab) => hasTabContent(tab) || list.length > 1
  );

  if (!remaining.length) {
    const fresh = createDraftTab(1, now);
    return {
      tabs: [fresh],
      activeId: fresh.id,
      removedTabs,
      notifiableRemovedTabs,
      activeWasRemoved: true,
    };
  }

  const activeStillExists = remaining.some((tab) => tab.id === activeId);
  const nextActiveId = activeStillExists
    ? activeId
    : remaining[Math.max(0, Math.min(oldActiveIndex, remaining.length - 1))].id;

  return {
    tabs: remaining,
    activeId: nextActiveId,
    removedTabs,
    notifiableRemovedTabs,
    activeWasRemoved: !activeStillExists,
  };
}
