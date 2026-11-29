import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_NEWSLETTER_VOUCHER,
  buildSubscribeFeedback,
  normalizeNewsletterEmail,
  validateNewsletterEmail,
} from './newsletter.js';

test('normalizeNewsletterEmail trims and lowercases input', () => {
  assert.equal(normalizeNewsletterEmail('  User@Example.COM '), 'user@example.com');
  assert.equal(normalizeNewsletterEmail(null), '');
});

test('validateNewsletterEmail rejects empty and malformed emails', () => {
  assert.deepEqual(validateNewsletterEmail('   '), {
    valid: false,
    email: '',
    error: 'Vui lòng nhập địa chỉ email của bạn.',
  });
  assert.deepEqual(validateNewsletterEmail('not-an-email'), {
    valid: false,
    email: 'not-an-email',
    error: 'Địa chỉ email không đúng định dạng.',
  });
  assert.deepEqual(validateNewsletterEmail('foo@bar'), {
    valid: false,
    email: 'foo@bar',
    error: 'Địa chỉ email không đúng định dạng.',
  });
});

test('validateNewsletterEmail accepts valid emails and normalizes case', () => {
  assert.deepEqual(validateNewsletterEmail(' LoveTee.Fan@Gmail.com '), {
    valid: true,
    email: 'lovetee.fan@gmail.com',
    error: '',
  });
});

test('buildSubscribeFeedback formats new and existing subscriber responses', () => {
  const created = buildSubscribeFeedback({
    alreadySubscribed: false,
    voucherCode: 'LOVETEE10',
    message: 'Đăng ký nhận bản tin khuyến mãi thành công!',
  });
  assert.deepEqual(created, {
    type: 'success',
    text: 'Đăng ký nhận bản tin khuyến mãi thành công!',
    code: 'LOVETEE10',
    alreadySubscribed: false,
  });

  const duplicate = buildSubscribeFeedback({ alreadySubscribed: true });
  assert.equal(duplicate.type, 'success');
  assert.equal(duplicate.code, DEFAULT_NEWSLETTER_VOUCHER);
  assert.equal(duplicate.alreadySubscribed, true);
  assert.match(duplicate.text, /LOVETEE10/);
});
