import { useId, useState } from 'react';
import { Check, CheckCircle2, Copy, Mail, Sparkles } from 'lucide-react';
import useToast from '../../hooks/useToast';
import { apiClient } from '../../services/apiClient';
import { buildSubscribeFeedback, validateNewsletterEmail } from '../../utils/newsletter';

/**
 * Reusable promotional email subscription component built with LoveTee design tokens (`ds-input`, `ds-btn`, `ds-btn-p`).
 * Supports `variant="card"` (promotional banner section) and `variant="inline"` (footer / compact containers).
 * Enters a `'success'` state with a subtle CSS entrance + animated checkmark icon upon submission.
 */
const NewsletterSignup = ({
  variant = 'card',
  surface = 'light',
  source = 'newsletter_signup',
  title = 'Nhận ưu đãi cặp đôi',
  description = 'Đăng ký email để nhận ngay voucher giảm 10% cho đơn đầu tiên và thông báo bộ sưu tập mới.',
  badge = 'Ưu đãi thành viên mới',
  placeholder = 'Nhập email của bạn...',
  buttonLabel = 'Đăng ký',
  loadingLabel = 'Đang gửi...',
  successLabel = 'Đã đăng ký',
  emailLabel = 'Email nhận ưu đãi',
  showToast = true,
  onSubscribed,
  className = '',
  formClassName = '',
  inputClassName = '',
  buttonClassName = '',
}) => {
  const toast = useToast();
  const inputId = useId();
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState('idle'); // 'idle' | 'submitting' | 'success' | 'error'
  const [feedback, setFeedback] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const isDark = surface === 'dark';
  const submitting = status === 'submitting';
  const isSuccess = status === 'success' && feedback?.type === 'success';

  const handleSubmit = async (event) => {
    event.preventDefault();
    const check = validateNewsletterEmail(email);
    if (!check.valid) {
      setStatus('error');
      setFeedback({ type: 'error', text: check.error });
      return;
    }

    try {
      setStatus('submitting');
      setFeedback(null);
      setCopiedCode(false);
      const res = await apiClient.post('/newsletter/subscribe', {
        email: check.email,
        source,
      }, { silent: true });

      const nextFeedback = buildSubscribeFeedback(res);
      setFeedback(nextFeedback);
      setStatus('success');
      if (!nextFeedback.alreadySubscribed) {
        setEmail('');
      }
      if (showToast) {
        toast.success(nextFeedback.alreadySubscribed
          ? `Email đã đăng ký! Mã ưu đãi của bạn: ${nextFeedback.code}`
          : `Đăng ký nhận tin thành công! Mã ưu đãi: ${nextFeedback.code}`);
      }
      onSubscribed?.(res);
    } catch (err) {
      setStatus('error');
      setFeedback({
        type: 'error',
        text: err?.message || 'Chưa thể đăng ký lúc này, vui lòng thử lại sau.',
      });
    }
  };

  const handleCopyCode = () => {
    if (!feedback?.code) return;
    navigator.clipboard?.writeText(feedback.code);
    setCopiedCode(true);
    if (showToast) {
      toast.success(`Đã sao chép mã ưu đãi "${feedback.code}"`);
    }
    setTimeout(() => setCopiedCode(false), 2500);
  };

  const formNode = (
    <form
      noValidate
      onSubmit={handleSubmit}
      className={formClassName || 'flex flex-col sm:flex-row gap-2'}
    >
      <label htmlFor={inputId} className="sr-only">
        {emailLabel}
      </label>
      <input
        id={inputId}
        type="email"
        autoComplete="email"
        value={email}
        onChange={(event) => {
          setEmail(event.target.value);
          if (status === 'error' || status === 'success') {
            setStatus('idle');
            if (feedback?.type === 'error') setFeedback(null);
          }
        }}
        placeholder={placeholder}
        aria-label={emailLabel}
        aria-invalid={status === 'error' ? 'true' : undefined}
        className={`ds-input min-w-0 sm:flex-1 shrink-0 ${inputClassName}`.trim()}
      />
      <button
        type="submit"
        disabled={submitting}
        className={`ds-btn ds-btn-p shrink-0 cursor-pointer ${
          isSuccess ? 'bg-ok hover:bg-ok shadow-none' : ''
        } ${buttonClassName}`.trim()}
      >
        {isSuccess && (
          <CheckCircle2 className="h-4 w-4 shrink-0 newsletter-icon-pop" aria-hidden="true" />
        )}
        <span>{submitting ? loadingLabel : isSuccess ? successLabel : buttonLabel}</span>
      </button>
    </form>
  );

  const feedbackNode = feedback && (
    <div
      role={feedback.type === 'error' ? 'alert' : 'status'}
      className={`mt-3 rounded-[12px] px-3.5 py-2.5 text-xs flex items-start justify-between gap-2.5 border ${
        feedback.type === 'success'
          ? `newsletter-success-enter ${
            isDark
              ? 'bg-emerald-950/70 text-emerald-200 border-emerald-700/50'
              : 'bg-ok-bg text-ok border-ok/20'
          }`
          : (isDark
            ? 'bg-red-950/70 text-red-200 border-red-700/50'
            : 'bg-red-50 text-price border-red-200')
      }`}
    >
      <div className="flex items-start gap-2 min-w-0">
        {feedback.type === 'success' && (
          <span
            className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full newsletter-icon-pop ${
              isDark ? 'bg-emerald-500/20 text-emerald-300' : 'bg-ok/15 text-ok'
            }`}
            aria-hidden="true"
          >
            <Check className="w-3.5 h-3.5" />
          </span>
        )}
        <span className="leading-relaxed">{feedback.text}</span>
      </div>
      {feedback.type === 'success' && feedback.code && (
        <button
          type="button"
          onClick={handleCopyCode}
          aria-label={`Sao chép mã ${feedback.code}`}
          className={`shrink-0 inline-flex items-center gap-1 rounded-[8px] px-2 py-1 font-mono text-[11px] font-bold transition-colors cursor-pointer ${
            isDark
              ? 'bg-white/15 text-white hover:bg-white/25'
              : 'bg-white text-ink border border-warm-200 hover:bg-warm-50'
          }`}
        >
          {copiedCode ? <Check className="w-3 h-3" aria-hidden="true" /> : <Copy className="w-3 h-3" aria-hidden="true" />}
          {copiedCode ? 'Đã chép' : feedback.code}
        </button>
      )}
    </div>
  );

  if (variant === 'inline') {
    return (
      <div data-status={status} className={`round-ui ${className}`.trim()}>
        {formNode}
        {feedbackNode}
      </div>
    );
  }

  return (
    <section
      data-status={status}
      aria-label={title || 'Đăng ký nhận bản tin khuyến mãi'}
      className={`round-ui ds-card border border-[#eee1d4] px-6 py-7 sm:px-8 transition-colors duration-200 ${className}`.trim()}
    >
      <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex max-w-[560px] flex-col gap-2">
          {badge && (
            <span className="ds-tag inline-flex items-center gap-1.5 self-start">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {badge}
            </span>
          )}
          {title && (
            <h2 className="flex items-center gap-2.5 text-2xl font-semibold tracking-normal text-ink">
              {isSuccess ? (
                <CheckCircle2 className="h-5 w-5 text-ok shrink-0 newsletter-icon-pop" aria-hidden="true" />
              ) : (
                <Mail className="h-5 w-5 text-btn shrink-0" aria-hidden="true" />
              )}
              <span>{title}</span>
            </h2>
          )}
          {description && (
            <p className="text-sm leading-relaxed text-warm-500">
              {description}
            </p>
          )}
        </div>

        <div className="w-full lg:max-w-md shrink-0">
          {formNode}
          {feedbackNode}
        </div>
      </div>
    </section>
  );
};

export default NewsletterSignup;
