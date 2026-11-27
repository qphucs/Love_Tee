import test from 'node:test';
import assert from 'node:assert/strict';
import { groupCartLines, isLineSelectable, shirtCount } from './cartPairs.js';

const items = [
  { cartItemId: 3, pairGroupId: null, quantity: 2 },
  { cartItemId: 5, pairGroupId: 'g1', quantity: 1 },
  { cartItemId: 4, pairGroupId: 'g1', quantity: 1, available: false },
];

test('pairs become one row with their two lines, older first', () => {
  const rows = groupCartLines(items);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].type, 'single');
  assert.equal(rows[1].type, 'pair');
  assert.deepEqual(rows[1].lines.map((line) => line.cartItemId), [4, 5]);
});

test('a pair line is selectable only when both lines are available', () => {
  assert.equal(isLineSelectable(items[0], items), true);
  assert.equal(isLineSelectable(items[1], items), false);
});

test('a lone pair line is shown as a single row; shirts are counted', () => {
  assert.equal(groupCartLines([{ cartItemId: 9, pairGroupId: 'x', quantity: 1 }])[0].type, 'single');
  assert.equal(shirtCount(items), 4);
});
