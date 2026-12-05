import { Link } from 'react-router-dom';
import { ShoppingBag } from 'lucide-react';
import UiEmptyState from '../ui/EmptyState';

/**
 * Trạng thái trống cho trang khách (giỏ, đơn, voucher...): cùng giao diện với components/ui/EmptyState,
 * thêm nút qua actionText + actionLink (dẫn sang trang khác) hoặc onAction (bấm để làm gì đó).
 */
export const EmptyState = ({
  icon = ShoppingBag,
  title = 'Giỏ hàng đang trống',
  description = 'Bạn chưa có sản phẩm nào trong giỏ hàng. Hãy khám phá các mẫu áo đôi của LoveTee nhé!',
  actionText = 'Khám phá sản phẩm ngay',
  actionLink = '/products',
  onAction,
  className = '',
}) => (
  <UiEmptyState
    icon={icon}
    title={title}
    description={description}
    className={`max-w-lg mx-auto bg-white ${className}`}
    action={onAction
      ? <button type="button" onClick={onAction} className="btn-primary">{actionText}</button>
      : actionLink ? <Link to={actionLink} className="btn-primary">{actionText}</Link> : null}
  />
);

export default EmptyState;
