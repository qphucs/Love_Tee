import { useState } from 'react';
import { Mail, Check, Copy, CheckCheck, Loader2, Sparkles, Gift, AlertCircle, ArrowRight } from 'lucide-react';
import toast from '../feedback/toastStore';
import { validateNewsletterEmail, WELCOME_VOUCHER_CODE, NEWSLETTER_STORAGE_KEY } from '../../utils/newsletterValidator';

/**
 * NewsletterSubscription Component
 * Captures user emails for promotional marketing with real-time validation,
 * API subscription call, celebratory voucher reward, and clipboard copy.
 */
export function NewsletterSubscription({
  variant = 'compact', // 'compact' (footer column) | 'banner' (full-width promo block)
  className = '',
}) {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successData, setSuccessData] = useState(() => {
    try {
      const saved = localStorage.getItem(NEWSLETTER_STORAGE_KEY);
      if (saved) {
        return {
          email: saved,
          voucherCode: WELCOME_VOUCHER_CODE,
          isReturning: true,
        };
      }
    } catch {
      // Ignore storage errors
    }
    return null;
  });
  const [copied, setCopied] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    const validation = validateNewsletterEmail(email);
    if (!validation.isValid) {
      setErrorMessage(validation.error);
      return;
    }

    setLoading(true);

    try {
      const res = await fetch('/api/v1/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: validation.sanitizedEmail,
          source: variant === 'banner' ? 'footer_banner' : 'footer_column',
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok && !data.alreadySubscribed) {
        throw new Error(data.message || 'Không thể đăng ký nhận tin. Vui lòng thử lại sau.');
      }

      const voucher = data.voucherCode || WELCOME_VOUCHER_CODE;

      try {
        localStorage.setItem(NEWSLETTER_STORAGE_KEY, validation.sanitizedEmail);
      } catch {
        // Ignore
      }

      setSuccessData({
        email: validation.sanitizedEmail,
        voucherCode: voucher,
        isReturning: Boolean(data.alreadySubscribed),
      });

      if (data.alreadySubscribed) {
        toast.info(data.message || 'Email này đã đăng ký trước đó. Mã ưu đãi của bạn: ' + voucher);
      } else {
        toast.success(`🎉 Đăng ký thành công! Mã ưu đãi của bạn: ${voucher}`);
      }

      setEmail('');
    } catch (err) {
      // Offline / fallback tolerance: still grant voucher locally
      const fallbackVoucher = WELCOME_VOUCHER_CODE;
      try {
        localStorage.setItem(NEWSLETTER_STORAGE_KEY, validation.sanitizedEmail);
      } catch {
        // Ignore
      }
      setSuccessData({
        email: validation.sanitizedEmail,
        voucherCode: fallbackVoucher,
        isReturning: false,
      });
      toast.success(`🎉 Đăng ký thành công! Mã ưu đãi của bạn: ${fallbackVoucher}`);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      toast.success(`Đã sao chép mã ưu đãi ${code}!`);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.info(`Mã ưu đãi của bạn: ${code}`);
    }
  };

  const handleReset = () => {
    try {
      localStorage.removeItem(NEWSLETTER_STORAGE_KEY);
    } catch {
      // Ignore
    }
    setSuccessData(null);
    setEmail('');
    setErrorMessage('');
  };

  if (variant === 'banner') {
    return (
      <div
        data-testid="newsletter-banner"
        className={`relative overflow-hidden rounded-3xl bg-gradient-to-r from-warm-800 via-warm-900 to-warm-950 border border-warm-700/60 p-6 sm:p-8 lg:p-10 shadow-xl ${className}`}
      >
        <div className="absolute top-0 right-0 -mr-10 -mt-10 w-44 h-44 bg-primary-500/10 rounded-full blur-2xl pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row items-center justify-between gap-6 lg:gap-10">
          <div className="max-w-xl text-center lg:text-left">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-primary-500/20 text-primary-400 border border-primary-500/30 mb-3">
              <Gift className="w-3.5 h-3.5" /> Ưu đãi độc quyền cho cặp đôi
            </span>
            <h3 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              Đăng ký nhận tin & Nhận ngay Voucher 10%
            </h3>
            <p className="text-sm text-warm-300 mt-2 leading-relaxed">
              Trở thành người đầu tiên biết về bộ sưu tập áo đôi mùa mới, các chương trình flash sale ngày lễ và nhận cẩm nang quà tặng tình yêu lãng mạn.
            </p>
          </div>

          <div className="w-full lg:max-w-md">
            {successData ? (
              <div
                data-testid="newsletter-success-msg"
                className="rounded-2xl bg-warm-800/90 border border-primary-500/40 p-4 sm:p-5 text-white space-y-3"
              >
                <div className="flex items-center gap-2.5 text-emerald-400 font-bold text-sm">
                  <Check className="w-5 h-5 shrink-0" />
                  <span>
                    {successData.isReturning
                      ? 'Email đã được ghi nhận nhận bản tin!'
                      : 'Đăng ký thành công! Cảm ơn bạn đã tham gia.'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 bg-warm-900/90 p-3 rounded-xl border border-warm-700">
                  <div>
                    <span className="text-[11px] text-warm-400 block font-medium">Mã giảm giá 10% đơn đầu tiên:</span>
                    <span className="font-mono text-base font-black tracking-wider text-primary-400">
                      {successData.voucherCode}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(successData.voucherCode)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-600 hover:bg-primary-500 text-white text-xs font-bold transition shadow-xs"
                  >
                    {copied ? <CheckCheck className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Đã chép' : 'Sao chép'}</span>
                  </button>
                </div>
                <div className="flex items-center justify-between text-xs text-warm-400 pt-1">
                  <span className="truncate max-w-[200px]">{successData.email}</span>
                  <button
                    type="button"
                    onClick={handleReset}
                    className="hover:text-primary-400 underline font-medium"
                  >
                    Đăng ký email khác
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} data-testid="newsletter-form" className="space-y-2">
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Mail className="w-4 h-4 text-warm-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      data-testid="newsletter-email-input"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (errorMessage) setErrorMessage('');
                      }}
                      placeholder="Nhập email của bạn..."
                      aria-label="Email nhận bản tin khuyến mãi"
                      disabled={loading}
                      className="w-full pl-10 pr-4 py-3 rounded-xl bg-white/10 border border-warm-700 text-sm text-white placeholder:text-warm-400 focus:outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition"
                    />
                  </div>
                  <button
                    type="submit"
                    data-testid="newsletter-submit-btn"
                    disabled={loading}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-primary-600 hover:bg-primary-500 text-white text-sm font-bold transition shadow-md disabled:opacity-60 whitespace-nowrap"
                  >
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <span>Nhận voucher</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
                {errorMessage && (
                  <p className="flex items-center gap-1.5 text-xs text-rose-400 font-medium pl-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {errorMessage}
                  </p>
                )}
                <p className="text-[11px] text-warm-400 pl-1">
                  Cam kết bảo mật thông tin 100%. Không spam, bạn có thể hủy đăng ký bất cứ lúc nào.
                </p>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Compact variant (standard footer column)
  return (
    <div data-testid="newsletter-section" className={`space-y-3 ${className}`}>
      <div className="flex items-center gap-2">
        <h4 className="font-bold text-white text-sm">Đăng ký nhận ưu đãi</h4>
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary-500/20 text-primary-400 border border-primary-500/30">
          −10%
        </span>
      </div>

      <p className="text-xs text-warm-400 leading-relaxed">
        Nhận ngay voucher giảm 10% cho đơn hàng đầu tiên và cập nhật sớm các ưu đãi cặp đôi độc quyền.
      </p>

      {successData ? (
        <div
          data-testid="newsletter-success-msg"
          className="rounded-2xl bg-warm-800/80 border border-emerald-500/30 p-3.5 space-y-2.5 text-white"
        >
          <div className="flex items-center gap-2 text-emerald-400 font-bold text-xs">
            <Check className="w-4 h-4 shrink-0" />
            <span>
              {successData.isReturning ? 'Email đã đăng ký nhận tin!' : 'Đã đăng ký thành công!'}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 bg-warm-900/90 p-2.5 rounded-xl border border-warm-700/80">
            <div>
              <span className="text-[10px] text-warm-400 block font-medium">Mã voucher 10%:</span>
              <span className="font-mono text-sm font-black text-primary-400 tracking-wider">
                {successData.voucherCode}
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleCopyCode(successData.voucherCode)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-primary-600 hover:bg-primary-500 text-white text-[11px] font-bold transition shadow-xs"
              title="Sao chép mã"
            >
              {copied ? <CheckCheck className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? 'Đã chép' : 'Chép'}</span>
            </button>
          </div>

          <div className="flex items-center justify-between text-[11px] text-warm-400 pt-0.5">
            <span className="truncate max-w-[140px]">{successData.email}</span>
            <button
              type="button"
              onClick={handleReset}
              className="hover:text-primary-400 underline font-medium"
            >
              Đổi email
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} data-testid="newsletter-form" className="space-y-2">
          <div className="flex gap-2">
            <div className="relative flex-1 min-w-0">
              <input
                type="email"
                data-testid="newsletter-email-input"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errorMessage) setErrorMessage('');
                }}
                placeholder="Nhập email của bạn..."
                aria-label="Email nhận ưu đãi"
                disabled={loading}
                className="w-full rounded-full bg-white/10 border border-white/10 px-4 py-2 text-sm text-white placeholder:text-warm-400 focus:outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500 transition"
              />
            </div>
            <button
              type="submit"
              data-testid="newsletter-submit-btn"
              disabled={loading}
              className="rounded-full bg-primary-600 hover:bg-primary-500 text-white text-sm font-semibold px-4 sm:px-5 py-2 transition-colors shrink-0 disabled:opacity-60 flex items-center justify-center gap-1.5 shadow-sm"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <span>Đăng ký</span>
              )}
            </button>
          </div>

          {errorMessage && (
            <p className="flex items-center gap-1.5 text-xs text-rose-400 font-medium pl-1">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {errorMessage}
            </p>
          )}

          <div className="flex items-center gap-3 text-[11px] text-warm-400 pt-0.5">
            <span className="flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-amber-400" /> Voucher 10%
            </span>
            <span>•</span>
            <span>Deal độc quyền</span>
            <span>•</span>
            <span>Không spam</span>
          </div>
        </form>
      )}
    </div>
  );
}

export default NewsletterSubscription;
