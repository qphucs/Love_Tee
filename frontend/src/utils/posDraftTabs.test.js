import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DRAFT_EXPIRY_MS,
  createDraftTab,
  formatCountdown,
  getRemainingMs,
  isDraftTabExpired,
  pruneExpiredDraftTabs,
} from './posDraftTabs.js';

test('DRAFT_EXPIRY_MS is exactly 10 minutes', () => {
  assert.equal(DRAFT_EXPIRY_MS, 10 * 60 * 1000);
});

test('getRemainingMs and formatCountdown compute remaining mm:ss accurately', () => {
  const t0 = 1_700_000_000_000;
  const tab = createDraftTab(1, t0);

  assert.equal(getRemainingMs(tab, t0), 600_000);
  assert.equal(formatCountdown(getRemainingMs(tab, t0)), '10:00');

  assert.equal(getRemainingMs(tab, t0 + 61_000), 539_000);
  assert.equal(formatCountdown(getRemainingMs(tab, t0 + 61_000)), '08:59');

  assert.equal(getRemainingMs(tab, t0 + DRAFT_EXPIRY_MS), 0);
  assert.equal(formatCountdown(getRemainingMs(tab, t0 + DRAFT_EXPIRY_MS)), '00:00');
});

test('isDraftTabExpired returns true at or after 10 minutes', () => {
  const t0 = 1_700_000_000_000;
  const tab = createDraftTab(1, t0);

  assert.equal(isDraftTabExpired(tab, t0 + DRAFT_EXPIRY_MS - 1), false);
  assert.equal(isDraftTabExpired(tab, t0 + DRAFT_EXPIRY_MS), true);
  assert.equal(isDraftTabExpired(tab, t0 + DRAFT_EXPIRY_MS + 5_000), true);
});

test('pruneExpiredDraftTabs deletes only expired tabs and keeps valid ones', () => {
  const t0 = 1_700_000_000_000;
  const tab1 = { ...createDraftTab(1, t0), cart: [{ variantId: 1, quantity: 1 }] };
  const tab2 = { ...createDraftTab(2, t0 + 5 * 60 * 1000), cart: [{ variantId: 2, quantity: 1 }] };

  const result = pruneExpiredDraftTabs([tab1, tab2], tab1.id, t0 + DRAFT_EXPIRY_MS);

  assert.equal(result.tabs.length, 1);
  assert.equal(result.tabs[0].id, tab2.id);
  assert.equal(result.removedTabs.length, 1);
  assert.equal(result.removedTabs[0].id, tab1.id);
  assert.equal(result.notifiableRemovedTabs.length, 1);
  assert.equal(result.activeWasRemoved, true);
  assert.equal(result.activeId, tab2.id);
});

test('pruneExpiredDraftTabs creates a fresh empty Đơn 1 when the only tab with items expires', () => {
  const t0 = 1_700_000_000_000;
  const tab1 = {
    ...createDraftTab(1, t0),
    customer: { customerId: 10, fullName: 'LoveTee Admin' },
    cart: [{ variantId: 1, quantity: 1 }],
  };

  const now = t0 + DRAFT_EXPIRY_MS + 1000;
  const result = pruneExpiredDraftTabs([tab1], tab1.id, now);

  assert.equal(result.tabs.length, 1);
  assert.equal(result.tabs[0].no, 1);
  assert.equal(result.tabs[0].cart.length, 0);
  assert.equal(result.tabs[0].customer, null);
  assert.equal(result.tabs[0].updatedAt, now);
  assert.equal(result.notifiableRemovedTabs.length, 1);
  assert.equal(result.activeWasRemoved, true);
});

test('pruneExpiredDraftTabs does not emit notification when a single empty tab rolls over', () => {
  const t0 = 1_700_000_000_000;
  const emptyTab = createDraftTab(1, t0);

  const result = pruneExpiredDraftTabs([emptyTab], emptyTab.id, t0 + DRAFT_EXPIRY_MS);

  assert.equal(result.tabs.length, 1);
  assert.equal(result.removedTabs.length, 1);
  assert.equal(result.notifiableRemovedTabs.length, 0);
});
