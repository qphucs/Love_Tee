export const DEFAULT_NEWSLETTER_VOUCHER = 'LOVETEE10';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeNewsletterEmail(raw) {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

export function validateNewsletterEmail(raw) {
  const email = normalizeNewsletterEmail(raw);
  if (!email) {
    return { valid: false, email: '', error: 'Vui lòng nhập địa chỉ email của bạn.' };
  }
  if (!EMAIL_PATTERN.test(email)) {
    return { valid: false, email, error: 'Địa chỉ email không đúng định dạng.' };
  }
  return { valid: true, email, error: '' };
}

export function buildSubscribeFeedback(response) {
  const code = response?.voucherCode || DEFAULT_NEWSLETTER_VOUCHER;
  const alreadySubscribed = Boolean(response?.alreadySubscribed);
  const text = response?.message || (alreadySubscribed
    ? `Email này đã đăng ký nhận bản tin trước đó! Mã ưu đãi của bạn: ${code}`
    : `Đăng ký thành công! Mã giảm 10% của bạn: ${code}`);

  return {
    type: 'success',
    text,
    code,
    alreadySubscribed,
  };
}
