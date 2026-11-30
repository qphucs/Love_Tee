export const MAX_DRAFT_TABS = 5;
export const DRAFT_TTL_MS = 10 * 60 * 1000;

export function createDraftTab(no = 1, now = Date.now()) {
  return {
    id: `tab_${now}_${Math.random().toString(36).slice(2, 7)}`,
    no,
    cart: [],
    customer: null,
    voucherCodes: [],
    updatedAt: now,
  };
}

export function normalizeDraftTab(tab, fallbackNo = 1, now = Date.now()) {
  const safeNo = Number.isFinite(Number(tab?.no)) && Number(tab.no) > 0 ? Number(tab.no) : fallbackNo;
  return {
    id: tab?.id || `tab_${now}_${safeNo}`,
    no: safeNo,
    cart: Array.isArray(tab?.cart) ? tab.cart : [],
    customer: tab?.customer || null,
    voucherCodes: Array.isArray(tab?.voucherCodes) ? tab.voucherCodes : [],
    updatedAt: Number.isFinite(Number(tab?.updatedAt)) ? Number(tab.updatedAt) : now,
  };
}

export function getRemainingMs(tab, now = Date.now()) {
  const updatedAt = Number(tab?.updatedAt);
  if (!Number.isFinite(updatedAt)) return DRAFT_TTL_MS;
  return Math.max(0, DRAFT_TTL_MS - (now - updatedAt));
}

export function formatCountdown(ms) {
  const totalSec = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function pruneExpiredDraftTabs(tabs = [], activeId, now = Date.now()) {
  const list = Array.isArray(tabs) ? tabs : [];
  const alive = [];
  const notifiableRemovedTabs = [];
  let activeWasRemoved = false;

  for (const tab of list) {
    if (getRemainingMs(tab, now) <= 0) {
      if (tab.id === activeId) activeWasRemoved = true;
      if ((Array.isArray(tab.cart) && tab.cart.length > 0) || tab.customer) {
        notifiableRemovedTabs.push(tab);
      }
      continue;
    }
    alive.push(tab);
  }

  if (alive.length === 0) {
    const fresh = createDraftTab(1, now);
    return {
      tabs: [fresh],
      activeId: fresh.id,
      activeWasRemoved: true,
      notifiableRemovedTabs,
    };
  }

  const nextActiveId = alive.some((tab) => tab.id === activeId) ? activeId : alive[0].id;
  return {
    tabs: alive,
    activeId: nextActiveId,
    activeWasRemoved: activeWasRemoved || nextActiveId !== activeId,
    notifiableRemovedTabs,
  };
}
