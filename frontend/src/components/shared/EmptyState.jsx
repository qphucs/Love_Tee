import { Link } from 'react-router-dom';
import { ShoppingBag } from 'lucide-react';

export const EmptyState = ({
  icon: Icon = ShoppingBag,
  title = 'Giỏ hàng đang trống',
  description = 'Bạn chưa có sản phẩm nào trong giỏ hàng. Hãy khám phá các mẫu áo đôi tuyệt đẹp của LoveTee nhé!',
  actionText = 'Khám phá sản phẩm ngay',
  actionLink = '/products',
}) => {
  return (
    <div className="text-center py-16 px-6 bg-white rounded-3xl border border-gray-100 shadow-sm max-w-lg mx-auto">
      <div className="w-20 h-20 bg-pink-50 text-pink-600 rounded-3xl flex items-center justify-center mx-auto mb-6">
        <Icon className="w-10 h-10" />
      </div>
      <h3 className="text-2xl font-bold text-gray-900 mb-3">{title}</h3>
      <p className="text-gray-500 mb-8 text-sm leading-relaxed">{description}</p>
      {actionLink && (
        <Link
          to={actionLink}
          className="inline-flex items-center justify-center px-8 py-3.5 bg-pink-600 hover:bg-pink-700 text-white font-semibold rounded-2xl shadow-md shadow-pink-200 transition-all duration-200 hover:-translate-y-0.5"
        >
          {actionText}
        </Link>
      )}
    </div>
  );
};

export default EmptyState;
