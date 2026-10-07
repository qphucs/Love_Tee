import { CUSTOM_STATUS } from '../../utils/customRequestConstants';

const CustomStatusBadge = ({ status, label, className = '' }) => {
  const config = CUSTOM_STATUS[status] || { label: status, badge: 'bg-gray-100 text-gray-600' };
  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${config.badge} ${className}`}>
      {label || config.label}
    </span>
  );
};

export default CustomStatusBadge;
