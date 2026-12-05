import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

const NotFound = () => (
  <div className="container-page flex min-h-[60vh] items-center py-20">
    <div className="flex max-w-xl flex-col gap-5">
      <span className="eyebrow text-primary-600">Lỗi 404</span>
      <p className="font-display text-[120px] font-bold leading-none text-primary-600 sm:text-[160px]">404</p>
      <h1 className="font-display text-3xl font-semibold uppercase text-ink">Không tìm thấy trang</h1>
      <p className="text-sm text-warm-500">Đường dẫn không tồn tại hoặc đã được thay đổi.</p>
      <Link to="/" className="pill-red self-start">
        Về trang chủ <span className="pill-arrow"><ArrowRight className="h-4 w-4" aria-hidden="true" /></span>
      </Link>
    </div>
  </div>
);

export default NotFound;
