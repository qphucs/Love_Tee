/**
 * Validates an email address for newsletter subscription.
 *
 * @param {string} email
 * @returns {{ isValid: boolean, error: string|null, sanitizedEmail: string }}
 */
export function validateNewsletterEmail(email) {
  if (!email || typeof email !== 'string') {
    return {
      isValid: false,
      error: 'Vui lòng nhập địa chỉ email của bạn.',
      sanitizedEmail: '',
    };
  }

  const sanitizedEmail = email.trim().toLowerCase();

  if (!sanitizedEmail) {
    return {
      isValid: false,
      error: 'Vui lòng nhập địa chỉ email của bạn.',
      sanitizedEmail: '',
    };
  }

  // Standard RFC 5322 compatible regex check
  const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

  if (!emailRegex.test(sanitizedEmail)) {
    return {
      isValid: false,
      error: 'Địa chỉ email không hợp lệ (ví dụ: ban@example.com).',
      sanitizedEmail,
    };
  }

  if (sanitizedEmail.length > 254) {
    return {
      isValid: false,
      error: 'Địa chỉ email quá dài.',
      sanitizedEmail,
    };
  }

  return {
    isValid: true,
    error: null,
    sanitizedEmail,
  };
}

export const WELCOME_VOUCHER_CODE = 'LOVETEE10';
export const NEWSLETTER_STORAGE_KEY = 'lovetee_newsletter_subscribed_email';
