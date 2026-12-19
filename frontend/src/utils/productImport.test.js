import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { importCostError } from './productImport.js';

test('no stock-in slip: purchase price is optional', () => {
  assert.equal(importCostError([], null), undefined);
  assert.equal(importCostError(undefined, null), undefined);
});

test('stock-in slip without purchase price is refused before calling the backend', () => {
  const lines = [{ key: 'M-Đen', quantity: 10 }];
  assert.match(importCostError(lines, null), /giá gốc/i);
  assert.match(importCostError(lines, 0), /giá gốc/i);
  assert.match(importCostError(lines, ''), /giá gốc/i);
});

test('stock-in slip with purchase price passes', () => {
  assert.equal(importCostError([{ key: 'M-Đen', quantity: 10 }], 150000), undefined);
});

test('admin header shrinks instead of overflowing on narrow screens', () => {
  const source = readFileSync(new URL('../layouts/AdminLayout.jsx', import.meta.url), 'utf8');
  const header = source.slice(source.indexOf('<header'), source.indexOf('</header>'));
  assert.match(header, /className="flex items-center gap-3 min-w-0 flex-1"/, 'left block must be allowed to shrink');
  assert.match(header, /className="flex items-center gap-3 shrink-0"/, 'right block keeps its size');
  assert.doesNotMatch(header, /w-\[26rem\] max-w-\[40vw\]/, 'search box must not have a fixed width');
});
