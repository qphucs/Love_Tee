import { Link } from 'react-router-dom';
import { Heart, Globe, Camera, MessageCircle, MapPin, Phone, Mail } from 'lucide-react';
import useStoreInfo from '../hooks/useStoreInfo';
import NewsletterSubscription from '../components/newsletter/NewsletterSubscription';

const SUPPORT_LINKS = ['Hướng dẫn mua hàng', 'Chính sách đổi trả', 'Chính sách vận chuyển', 'Câu hỏi thường gặp'];
const ABOUT_LINKS = ['Giới thiệu thương hiệu', 'Liên hệ', 'Điều khoản sử dụng', 'Chính sách bảo mật'];

const SocialLinks = () => (
  <div className="flex gap-3">
    {[Globe, Camera, MessageCircle].map((Icon, index) => (
      <a key={index} href="#" aria-label="Mạng xã hội" className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center text-white hover:bg-primary-600 transition-colors">
        <Icon className="w-4 h-4" />
      </a>
    ))}
  </div>
);

/** Footer of the shop: dark, 4 columns; the contact block is the shop information (/store-info, edited in the admin settings). */
const Footer = () => {
  const shop = useStoreInfo();
  return (
    <footer className="bg-warm-900 text-warm-300 pt-12 pb-6">
      <div className="w-full px-4 sm:px-6 lg:px-10">
        <NewsletterSubscription variant="banner" className="mb-12" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 mb-10">
          <div className="space-y-4">
            <Link to="/" className="flex items-center gap-2">
              <Heart className="w-9 h-9 text-primary-500" strokeWidth={1.75} />
              <span>
                <span className="text-2xl font-black text-white block leading-none">LoveTee</span>
                <span className="text-[9px] uppercase font-semibold tracking-[0.18em] text-warm-400 block mt-1">Wear love. Share love.</span>
              </span>
            </Link>
            <address className="not-italic text-sm space-y-1.5">
              <p className="font-semibold text-white">{shop.storeName}</p>
              {shop.address && <p className="flex gap-2"><MapPin className="w-4 h-4 mt-0.5 shrink-0 text-primary-500" />{shop.address}</p>}
              {shop.phone && <p className="flex gap-2"><Phone className="w-4 h-4 mt-0.5 shrink-0 text-primary-500" /><a href={`tel:${shop.phone}`} className="hover:text-white">{shop.phone}</a></p>}
              {shop.email && <p className="flex gap-2"><Mail className="w-4 h-4 mt-0.5 shrink-0 text-primary-500" /><a href={`mailto:${shop.email}`} className="hover:text-white break-all">{shop.email}</a></p>}
            </address>
            <SocialLinks />
          </div>

          <div>
            <h4 className="font-bold text-white mb-4 text-sm">Hỗ trợ khách hàng</h4>
            <ul className="space-y-2.5 text-sm">
              {SUPPORT_LINKS.map((label) => <li key={label}><a href="#" className="hover:text-white transition-colors">{label}</a></li>)}
            </ul>
          </div>

          <div>
            <h4 className="font-bold text-white mb-4 text-sm">Về LoveTee</h4>
            <ul className="space-y-2.5 text-sm">
              {ABOUT_LINKS.map((label) => <li key={label}><a href="#" className="hover:text-white transition-colors">{label}</a></li>)}
            </ul>
          </div>

          <div>
            <NewsletterSubscription variant="compact" />
          </div>
        </div>

        <div className="border-t border-white/10 pt-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-warm-400">
          <p>© {new Date().getFullYear()} {shop.storeName}. All rights reserved.</p>
          <p className="flex items-center gap-1.5">Thời trang cặp đôi • Lan tỏa yêu thương <Heart className="w-3.5 h-3.5 text-primary-500 fill-primary-500" /></p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
