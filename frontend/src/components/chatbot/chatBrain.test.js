import test from 'node:test';
import assert from 'node:assert/strict';
import { understand, parseMoney, suggestSize } from './chatBrain.js';

test('money: k, triệu, dots', () => {
  assert.equal(parseMoney('500k'), 500000);
  assert.equal(parseMoney('1tr2'), 1200000);
  assert.equal(parseMoney('1,5 triệu'), 1500000);
  assert.equal(parseMoney('350.000'), 350000);
  assert.equal(parseMoney('abc'), null);
});

test('product search with price and colour', () => {
  const r = understand('Tìm áo hoodie màu trắng dưới 500k');
  assert.equal(r.intent, 'product');
  assert.equal(r.keyword, 'hoodie');
  assert.equal(r.color, 'Trắng');
  assert.equal(r.maxPrice, 500000);
  assert.equal(r.minPrice, null);
});

test('price range, "đến" is not the colour Đen', () => {
  const r = understand('áo đôi từ 200k đến 400k');
  assert.equal(r.intent, 'product');
  assert.equal(r.minPrice, 200000);
  assert.equal(r.maxPrice, 400000);
  assert.equal(r.color, null);
});

test('màu đen / màu đỏ only after "màu"', () => {
  assert.equal(understand('có áo màu đen không').color, 'Đen');
  assert.equal(understand('áo màu đỏ').color, 'Đỏ');
  assert.equal(understand('đồ đôi').color, null);
});

test('size from height and weight, without marks', () => {
  const r = understand('minh cao 1m65 nang 55kg mac size gi');
  assert.equal(r.intent, 'size');
  assert.equal(r.height, 165);
  assert.equal(r.weight, 55);
  assert.equal(suggestSize(165, 55), 'M');
  assert.equal(understand('170cm 70kg').height, 170);
  assert.equal(understand('cao 1m6').height, 160);
  assert.equal(understand('1.72m').height, 172);
});

test('size takes the larger of height and weight', () => {
  assert.equal(suggestSize(158, 45), 'S');
  assert.equal(suggestSize(158, 70), 'XL');
  assert.equal(suggestSize(185, null), 'XXL');
  assert.equal(suggestSize(null, null), null);
});

test('other intents', () => {
  assert.equal(understand('phí ship bao nhiêu').intent, 'shipping');
  assert.equal(understand('có mã giảm giá không').intent, 'voucher');
  assert.equal(understand('kiểm tra đơn hàng').intent, 'order');
  assert.equal(understand('đơn INV202611200003 tới đâu rồi').orderCode, 'INV202611200003');
  assert.equal(understand('muốn đổi size được không').intent, 'returns');
  assert.equal(understand('cho xin hotline').intent, 'human');
  assert.equal(understand('xin chào shop').intent, 'greeting');
  assert.equal(understand('cảm ơn nha').intent, 'thanks');
  assert.equal(understand('qwerty').intent, 'unknown');
});
