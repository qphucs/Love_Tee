import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Heart,
  MapPin,
  Phone,
  Mail,
  Clock,
  Truck,
  ShieldCheck,
  RefreshCw,
  ArrowRight,
  Check,
  X,
  Globe,
  Camera,
  MessageCircle,
} from 'lucide-react';
import useStoreInfo from '../hooks/useStoreInfo';
import LogoMark from '../components/ui/LogoMark';
import { apiClient } from '../services/apiClient';
import { formatCurrency } from '../utils/formatCurrency';
import { FREESHIP_THRESHOLD, INNER_SHIPPING_FEE, OUTER_SHIPPING_FEE } from '../utils/shipping';

const SHOP_LINKS = [
  { to: '/products', label: 'Tất cả sản phẩm' },
  { to: '/custom', label: 'Thiết kế áo đôi Custom' },
  { to: '/loveday', label: 'Hồ sơ Love Day' },
  { to: '/me/vouchers', label: 'Kho Voucher & Ưu đãi' },
  { to: '/cart', label: 'Giỏ hàng của bạn' },
  { to: '/me/orders', label: 'Tra cứu đơn hàng' },
];

const POLICY_ITEMS = [
  {
    key: 'shipping',
    label: 'Chính sách vận chuyển',
    title: 'Chính sách vận chuyển & Freeship',
    summary: [
      `Miễn phí vận chuyển toàn quốc cho đơn hàng từ ${formatCurrency(FREESHIP_THRESHOLD)}.`,
      `Đồng giá nội tỉnh (TP.HCM): ${formatCurrency(INNER_SHIPPING_FEE)} (dự kiến 1–2 ngày làm việc).`,
      `Đồng giá ngoại tỉnh / toàn quốc: ${formatCurrency(OUTER_SHIPPING_FEE)} (dự kiến 2–4 ngày làm việc).`,
      'Đóng gói hộp quà chỉnh chu, hỗ trợ giao hàng kiểm tra trước khi thanh toán.',
    ],
  },
  {
    key: 'returns',
    label: 'Chính sách đổi trả 7 ngày',
    title: 'Chính sách đổi size & hoàn trả',
    summary: [
      'Hỗ trợ đổi size hoặc đổi mẫu miễn phí trong vòng 7 ngày kể từ ngày nhận hàng.',
      'Sản phẩm cần còn nguyên tem mác, chưa qua giặt tẩy và không có dấu hiệu hư hỏng do tác động bên ngoài.',
      'Hoàn tiền 100% vào Ví LoveTee hoặc tài khoản ngân hàng nếu phát sinh lỗi từ nhà sản xuất.',
    ],
  },
  {
    key: 'guide',
    label: 'Hướng dẫn chọn size & bảo quản',
    title: 'Hướng dẫn chọn size & bảo quản áo đôi',
    summary: [
      'Áo thun LoveTee form rộng chuẩn Gen Z (unisex) từ S đến XL, phù hợp cho cả nam và nữ.',
      'Giặt mặt trái bằng nước lạnh ở chế độ nhẹ, không dùng chất tẩy mạnh và tránh ủi trực tiếp lên hình in.',
      'Bạn có thể đặt may / in theo kích thước riêng trong mục Áo đôi Custom.',
    ],
  },
  {
    key: 'privacy',
    label: 'Điều khoản & Bảo mật',
    title: 'Điều khoản sử dụng & Bảo mật thông tin',
    summary: [
      'Mọi thông tin cá nhân, địa chỉ giao nhận và dữ liệu cặp đôi được bảo mật tuyệt đối và chỉ sử dụng cho mục đích xử lý đơn hàng.',
      'LoveTee cam kết không chia sẻ dữ liệu khách hàng cho bên thứ ba ngoài đơn vị vận chuyển đối tác.',
      'Thanh toán trực tuyến qua VietQR / VNPay và Ví LoveTee được đối soát minh bạch theo mã đơn hàng.',
    ],
  },
];

const SOCIAL_LINKS = [
  { name: 'Website & Fanpage LoveTee', href: 'https://facebook.com', icon: Globe },
  { name: 'Instagram LoveTee', href: 'https://instagram.com', icon: Camera },
  { name: 'Hỗ trợ Zalo / Chat', href: 'mailto:cskh@lovetee.vn', icon: MessageCircle },
];

/**
 * Responsive footer matching the LoveTee "Nâu cacao · Kem · Nâu đất" palette.
 * Includes shop links, policy details modal, contact info from useStoreInfo(), and newsletter signup.
 */
const Footer = () => {
  const shop = useStoreInfo();
  const storeName = shop?.storeName || 'LoveTee';
  const address = shop?.address || '128 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh';
  const phone = shop?.phone || '0901 234 567';
  const email = shop?.email || 'cskh@lovetee.vn';

  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [subscribeFeedback, setSubscribeFeedback] = useState(null);
  const [activePolicy, setActivePolicy] = useState(null);

  const handleSubscribe = async (event) => {
    event.preventDefault();
    const trimmed = newsletterEmail.trim();
    if (!trimmed || !trimmed.includes('@')) {
      setSubscribeFeedback({ type: 'error', text: 'Vui lòng nhập địa chỉ email hợp lệ.' });
      return;
    }
    try {
      setSubmitting(true);
      setSubscribeFeedback(null);
      const res = await apiClient.post('/newsletter/subscribe', {
        email: trimmed,
        source: 'footer_newsletter',
      }, { silent: true });
      const code = res?.voucherCode || 'LOVETEE10';
      setSubscribeFeedback({
        type: 'success',
        text: res?.message || `Đăng ký thành công! Mã giảm 10% của bạn: ${code}`,
        code,
      });
      setNewsletterEmail('');
    } catch (err) {
      setSubscribeFeedback({
        type: 'error',
        text: err?.message || 'Chưa thể đăng ký lúc này, vui lòng thử lại sau.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <footer id="footer" className="round-ui bg-warm-900 text-warm-200 border-t border-warm-800 pt-12 pb-20 sm:pb-8">
        <div className="w-full px-4 sm:px-6 lg:px-10">
          {/* Top Trust / Service Highlights */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pb-10 mb-10 border-b border-white/10">
            <div className="flex items-center gap-3.5 rounded-[16px] bg-white/[0.04] px-4 py-3.5">
              <div className="w-10 h-10 rounded-full bg-btn/30 text-primary-200 flex items-center justify-center shrink-0">
                <Truck className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm font-semibold text-white">Freeship đơn từ {formatCurrency(FREESHIP_THRESHOLD)}</p>
                <p className="text-xs text-warm-400">Nội tỉnh 20K · Toàn quốc 30K</p>
              </div>
            </div>
            <div className="flex items-center gap-3.5 rounded-[16px] bg-white/[0.04] px-4 py-3.5">
              <div className="w-10 h-10 rounded-full bg-btn/30 text-primary-200 flex items-center justify-center shrink-0">
                <RefreshCw className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm font-semibold text-white">Đổi size miễn phí 7 ngày</p>
                <p className="text-xs text-warm-400">Thủ tục nhanh gọn, hỗ trợ tận nơi</p>
              </div>
            </div>
            <div className="flex items-center gap-3.5 rounded-[16px] bg-white/[0.04] px-4 py-3.5">
              <div className="w-10 h-10 rounded-full bg-btn/30 text-primary-200 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm font-semibold text-white">Chất liệu Cotton chuẩn mịn</p>
                <p className="text-xs text-warm-400">Thanh toán COD, VietQR & Ví LoveTee</p>
              </div>
            </div>
          </div>

          {/* Main 4-section responsive grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10 mb-10">
            {/* Brand & Contact Info */}
            <div className="lg:col-span-4 space-y-4">
              <Link to="/" className="inline-flex items-center gap-3 text-primary-200 hover:opacity-90 transition-opacity">
                <LogoMark className="h-8 w-10 text-primary-300" />
                <span>
                  <span className="text-2xl font-extrabold text-white block leading-none tracking-tight">{storeName}</span>
                  <span className="text-[10px] uppercase font-semibold tracking-[0.18em] text-warm-400 block mt-1">
                    Wear together · Feel closer
                  </span>
                </span>
              </Link>

              <p className="text-sm text-warm-300 leading-relaxed max-w-sm">
                Thương hiệu thời trang cặp đôi & áo thun thiết kế dành cho giới trẻ, kết nối từng khoảnh khắc đáng nhớ của hai bạn.
              </p>

              <address className="not-italic text-sm space-y-2.5 text-warm-300">
                <p className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-primary-300" aria-hidden="true" />
                  <span>{address}</span>
                </p>
                <p className="flex items-center gap-2.5">
                  <Phone className="w-4 h-4 shrink-0 text-primary-300" aria-hidden="true" />
                  <a href={`tel:${phone.replace(/\s+/g, '')}`} className="hover:text-white transition-colors">
                    {phone}
                  </a>
                </p>
                <p className="flex items-center gap-2.5">
                  <Mail className="w-4 h-4 shrink-0 text-primary-300" aria-hidden="true" />
                  <a href={`mailto:${email}`} className="hover:text-white transition-colors break-all">
                    {email}
                  </a>
                </p>
                <p className="flex items-center gap-2.5 text-warm-400">
                  <Clock className="w-4 h-4 shrink-0 text-primary-300" aria-hidden="true" />
                  <span>08:30 – 21:30 (Tất cả các ngày trong tuần)</span>
                </p>
              </address>

              <div className="flex items-center gap-2.5 pt-1">
                {SOCIAL_LINKS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <a
                      key={item.name}
                      href={item.href}
                      target={item.href.startsWith('http') ? '_blank' : undefined}
                      rel={item.href.startsWith('http') ? 'noreferrer' : undefined}
                      aria-label={item.name}
                      className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center text-warm-100 hover:bg-btn hover:text-white transition-colors"
                    >
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </a>
                  );
                })}
              </div>
            </div>

            {/* Shop Sections */}
            <nav aria-label="Liên kết cửa hàng" className="lg:col-span-2">
              <h3 className="font-bold text-white mb-4 text-sm uppercase tracking-wider">Cửa hàng</h3>
              <ul className="space-y-2.5 text-sm">
                {SHOP_LINKS.map((item) => (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      className="inline-flex min-h-[32px] items-center text-warm-300 hover:text-white transition-colors"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>

            {/* Policies & Support */}
            <nav aria-label="Chính sách và hỗ trợ" className="lg:col-span-3">
              <h3 className="font-bold text-white mb-4 text-sm uppercase tracking-wider">Chính sách & Hỗ trợ</h3>
              <ul className="space-y-2.5 text-sm">
                {POLICY_ITEMS.map((policy) => (
                  <li key={policy.key}>
                    <button
                      type="button"
                      onClick={() => setActivePolicy(policy)}
                      className="inline-flex min-h-[32px] items-center text-left text-warm-300 hover:text-white transition-colors cursor-pointer"
                    >
                      {policy.label}
                    </button>
                  </li>
                ))}
                <li>
                  <Link
                    to="/#faq"
                    className="inline-flex min-h-[32px] items-center gap-1.5 text-warm-300 hover:text-white transition-colors"
                  >
                    Câu hỏi thường gặp <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </li>
              </ul>
            </nav>

            {/* Newsletter */}
            <div className="lg:col-span-3">
              <h3 className="font-bold text-white mb-4 text-sm uppercase tracking-wider">Nhận ưu đãi cặp đôi</h3>
              <p className="text-sm text-warm-300 mb-3 leading-relaxed">
                Đăng ký email để nhận ngay voucher giảm 10% cho đơn đầu tiên và thông báo bộ sưu tập mới.
              </p>
              <form className="flex flex-col sm:flex-row lg:flex-col xl:flex-row gap-2" onSubmit={handleSubscribe}>
                <input
                  type="email"
                  value={newsletterEmail}
                  onChange={(event) => setNewsletterEmail(event.target.value)}
                  placeholder="Nhập email của bạn..."
                  aria-label="Email nhận ưu đãi"
                  className="w-full sm:flex-1 lg:w-full lg:flex-none xl:flex-1 min-w-0 h-11 rounded-full bg-white/10 border border-white/15 px-4 text-sm text-white placeholder:text-warm-400 focus:outline-none focus:border-primary-300"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-11 shrink-0 rounded-full bg-btn hover:bg-btn-hover text-white text-sm font-semibold px-5 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Đang gửi...' : 'Đăng ký'}
                </button>
              </form>

              {subscribeFeedback && (
                <div
                  role="status"
                  className={`mt-3 rounded-[12px] px-3.5 py-2.5 text-xs flex items-start gap-2 ${
                    subscribeFeedback.type === 'success'
                      ? 'bg-emerald-950/70 text-emerald-200 border border-emerald-700/50'
                      : 'bg-red-950/70 text-red-200 border border-red-700/50'
                  }`}
                >
                  {subscribeFeedback.type === 'success' && <Check className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />}
                  <span>{subscribeFeedback.text}</span>
                </div>
              )}

              <div className="mt-5 flex flex-wrap gap-2 text-[11px] font-medium text-warm-300">
                <span className="rounded-full bg-white/10 px-2.5 py-1">COD</span>
                <span className="rounded-full bg-white/10 px-2.5 py-1">VietQR / VNPay</span>
                <span className="rounded-full bg-white/10 px-2.5 py-1">Ví LoveTee</span>
              </div>
            </div>
          </div>

          {/* Bottom Bar */}
          <div className="border-t border-white/10 pt-6 sm:pr-16 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-warm-400">
            <p>© {new Date().getFullYear()} {storeName}. All rights reserved.</p>
            <p className="flex items-center gap-1.5 text-warm-300">
              Thời trang cặp đôi • Lan tỏa yêu thương
              <Heart className="w-3.5 h-3.5 text-primary-300 fill-primary-300" aria-hidden="true" />
            </p>
          </div>
        </div>
      </footer>

      {/* Policy Detail Modal */}
      {activePolicy && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="footer-policy-title"
          className="round-ui fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
          onClick={() => setActivePolicy(null)}
        >
          <div
            className="w-full max-w-lg rounded-[22px] bg-cream text-ink p-6 sm:p-7 shadow-card"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 mb-4">
              <h3 id="footer-policy-title" className="text-xl font-bold text-ink">
                {activePolicy.title}
              </h3>
              <button
                type="button"
                onClick={() => setActivePolicy(null)}
                aria-label="Đóng chính sách"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-warm-100 text-ink hover:bg-warm-200 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <ul className="space-y-3 text-sm leading-relaxed text-warm-700 mb-6">
              {activePolicy.summary.map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-btn shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
            <div className="flex justify-end gap-3">
              <Link
                to="/products"
                onClick={() => setActivePolicy(null)}
                className="ds-btn ds-btn-s"
              >
                Xem sản phẩm
              </Link>
              <button
                type="button"
                onClick={() => setActivePolicy(null)}
                className="ds-btn ds-btn-p cursor-pointer"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default Footer;
