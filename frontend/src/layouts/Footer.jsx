import { Link } from 'react-router-dom';
import { Globe, Camera, MessageCircle, MapPin, Phone, Mail, ArrowRight } from 'lucide-react';
import useStoreInfo from '../hooks/useStoreInfo';
import LogoMark from '../components/ui/LogoMark';

const SUPPORT_LINKS = ['Hướng dẫn mua hàng', 'Chính sách đổi trả', 'Chính sách vận chuyển', 'Câu hỏi thường gặp'];
const SUPPORT_PAGES = { 'Chính sách đổi trả': '/chinh-sach-doi-tra' };
const ABOUT_LINKS = ['Giới thiệu thương hiệu', 'Liên hệ', 'Điều khoản sử dụng', 'Chính sách bảo mật'];

const ColumnTitle = ({ children }) => (
  <h4 className="mb-5 text-[11px] font-semibold uppercase tracking-[0.18em] text-cream">{children}</h4>
);

const LinkList = ({ items }) => (
  <ul className="space-y-3 text-sm">
    {items.map((label) => (
      <li key={label}>
        {SUPPORT_PAGES[label]
          ? <Link to={SUPPORT_PAGES[label]} className="text-cream/65 transition-colors hover:text-cream">{label}</Link>
          : <a href="#" className="text-cream/65 transition-colors hover:text-cream">{label}</a>}
      </li>
    ))}
  </ul>
);

/** Footer of the shop: deep wine, 4 columns, thin cream lines; the contact block is the shop information (/store-info). */
const Footer = () => {
  const shop = useStoreInfo();
  return (
    <footer id="footer" className="bg-primary-800 text-cream/70">
      <div className="mx-auto w-full max-w-[1280px] px-4 pt-14 pb-8 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 border-b border-cream/15 pb-12 md:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_1.3fr]">
          <div className="space-y-5">
            <Link to="/" className="flex items-center gap-2.5 text-cream">
              <LogoMark className="h-7 w-9" />
              <span className="font-display text-xl uppercase tracking-[0.08em]">Love Tee</span>
            </Link>
            <address className="space-y-2 text-sm not-italic">
              <p className="font-medium text-cream">{shop.storeName}</p>
              {shop.address && <p className="flex gap-2.5"><MapPin className="mt-0.5 h-4 w-4 shrink-0" />{shop.address}</p>}
              {shop.phone && <p className="flex gap-2.5"><Phone className="mt-0.5 h-4 w-4 shrink-0" /><a href={`tel:${shop.phone}`} className="hover:text-cream">{shop.phone}</a></p>}
              {shop.email && <p className="flex gap-2.5"><Mail className="mt-0.5 h-4 w-4 shrink-0" /><a href={`mailto:${shop.email}`} className="break-all hover:text-cream">{shop.email}</a></p>}
            </address>
            <div className="flex gap-2">
              {[Globe, Camera, MessageCircle].map((Icon, index) => (
                <a key={index} href="#" aria-label="Mạng xã hội"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-cream/25 text-cream/80 transition-colors hover:border-cream hover:text-cream">
                  <Icon className="h-4 w-4" />
                </a>
              ))}
            </div>
          </div>

          <div>
            <ColumnTitle>Hỗ trợ khách hàng</ColumnTitle>
            <LinkList items={SUPPORT_LINKS} />
          </div>

          <div>
            <ColumnTitle>Về LoveTee</ColumnTitle>
            <LinkList items={ABOUT_LINKS} />
          </div>

          <div>
            <ColumnTitle>Nhận ưu đãi</ColumnTitle>
            <p className="mb-4 text-sm">Nhận voucher 10% cho đơn hàng đầu tiên của bạn.</p>
            <form className="flex h-11 items-center rounded-full border border-cream/30 pl-4 pr-1 transition-colors focus-within:border-cream"
              onSubmit={(event) => event.preventDefault()}>
              <input type="email" placeholder="Email của bạn" aria-label="Email nhận ưu đãi"
                className="min-w-0 flex-1 bg-transparent text-sm text-cream placeholder:text-cream/45 focus:outline-none" />
              <button type="submit" aria-label="Đăng ký"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cream text-primary-700 transition-colors hover:bg-white">
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>

        <div className="flex flex-col items-center justify-between gap-2 pt-6 text-[11px] uppercase tracking-[0.14em] text-cream/50 sm:flex-row">
          <p>© {new Date().getFullYear()} {shop.storeName}</p>
          <p>Wear together · Feel closer</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
