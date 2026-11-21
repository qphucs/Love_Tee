import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveOrderProgress } from './orderProgress.js';

test('resolveOrderProgress: steps before the current one are done and the later ones upcoming', () => {
  const res = resolveOrderProgress('processing');
  assert.equal(res.ended, null);
  assert.deepEqual(
    res.steps.map((s) => s.state),
    ['done', 'done', 'active', 'upcoming', 'upcoming']
  );
});

test('resolveOrderProgress: a completed order has every step done', () => {
  const res = resolveOrderProgress('completed');
  assert.equal(res.ended, null);
  assert.ok(res.steps.every((s) => s.state === 'done'));
});

test('resolveOrderProgress: a cancelled or refunded order leaves the line', () => {
  assert.equal(resolveOrderProgress('cancelled').ended, 'Đã hủy');
  assert.equal(resolveOrderProgress('refunded').ended, 'Đã hoàn tiền');
});

test('resolveOrderProgress: a missing or unknown status starts at the first step', () => {
  const res = resolveOrderProgress('unknown_status');
  assert.equal(res.ended, null);
  assert.equal(res.steps[0].state, 'active');
  assert.equal(res.steps[1].state, 'upcoming');
});
