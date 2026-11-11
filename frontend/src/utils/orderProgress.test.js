import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveOrderProgress } from './orderProgress.js';

const states = (status) => resolveOrderProgress(status).steps.map((step) => step.state);

test('resolveOrderProgress: steps before the current one are done and the later ones upcoming', () => {
  assert.deepEqual(states('pending'), ['active', 'upcoming', 'upcoming', 'upcoming']);
  assert.deepEqual(states('confirmed'), ['done', 'active', 'upcoming', 'upcoming']);
  assert.equal(resolveOrderProgress('shipping').current, 2);
  assert.deepEqual(states('processing'), states('confirmed')); // older orders
});

test('resolveOrderProgress: a completed order has every step done', () => {
  assert.deepEqual(states('completed'), ['done', 'done', 'done', 'done']);
});

test('resolveOrderProgress: a cancelled or refunded order leaves the line', () => {
  const cancelled = resolveOrderProgress('cancelled');
  assert.equal(cancelled.ended, 'Đã hủy');
  assert.equal(cancelled.current, -1);
  assert.deepEqual(states('refunded'), ['upcoming', 'upcoming', 'upcoming', 'upcoming']);
  assert.equal(resolveOrderProgress('refunded').ended, 'Đã hoàn tiền');
});

test('resolveOrderProgress: a missing or unknown status starts at the first step', () => {
  assert.equal(resolveOrderProgress(undefined).current, 0);
  assert.equal(resolveOrderProgress('whatever').current, 0);
});
