import test from 'node:test';
import assert from 'node:assert/strict';
import { validateNewsletterEmail, WELCOME_VOUCHER_CODE } from './newsletterValidator.js';

test('validateNewsletterEmail rejects empty or non-string inputs', () => {
  assert.equal(validateNewsletterEmail(null).isValid, false);
  assert.equal(validateNewsletterEmail(undefined).isValid, false);
  assert.equal(validateNewsletterEmail('').isValid, false);
  assert.equal(validateNewsletterEmail('   ').isValid, false);
});

test('validateNewsletterEmail rejects malformed emails', () => {
  assert.equal(validateNewsletterEmail('plainaddress').isValid, false);
  assert.equal(validateNewsletterEmail('@missingusername.com').isValid, false);
  assert.equal(validateNewsletterEmail('username@.com').isValid, false);
  assert.equal(validateNewsletterEmail('username@domain').isValid, false);
  assert.equal(validateNewsletterEmail('username@domain..com').isValid, false);
});

test('validateNewsletterEmail accepts and sanitizes valid emails', () => {
  const result1 = validateNewsletterEmail('Customer@Example.Com  ');
  assert.equal(result1.isValid, true);
  assert.equal(result1.sanitizedEmail, 'customer@example.com');
  assert.equal(result1.error, null);

  const result2 = validateNewsletterEmail('couple.love+discount@lovetee.vn');
  assert.equal(result2.isValid, true);
  assert.equal(result2.sanitizedEmail, 'couple.love+discount@lovetee.vn');
});

test('WELCOME_VOUCHER_CODE is defined for promotional marketing', () => {
  assert.equal(WELCOME_VOUCHER_CODE, 'LOVETEE10');
});
