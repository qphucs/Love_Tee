import test from 'node:test';
import assert from 'node:assert/strict';
import { notificationLink } from './notificationLinks.js';

const system = (title) => ({ type: 'system', title, refType: null, refId: null });

test('admin: a shift request opens the work schedules, not the couples', () => {
  assert.equal(notificationLink(system('Đăng ký ca: Lê Thu Ngân'), true), '/admin/schedules');
  assert.equal(notificationLink(system('Ca bán hàng chưa đóng: Lê Thu Ngân'), true), '/admin/shifts');
  assert.equal(notificationLink(system('Couple Tuấn & Vy nhận quà 100 ngày'), true), '/admin/couples');
  assert.equal(notificationLink(system('Thông báo khác'), true), null);
});

test('staff: shift news open "Lịch làm của tôi", invoices the counter invoices', () => {
  assert.equal(notificationLink(system('Đã duyệt Ca sáng 21/12/2026'), false, true), '/staff/schedule');
  assert.equal(notificationLink({ type: 'invoice_status', refType: 'invoice', refId: 9 }, false, true), '/staff/invoices?id=9');
});

test('customer: couple news and orders keep their pages', () => {
  assert.equal(notificationLink(system('Bạn có lời mời ghép đôi'), false), '/me/couple');
  assert.equal(notificationLink({ type: 'invoice_status', refType: 'invoice', refId: 9 }, false), '/me/orders/9');
});
