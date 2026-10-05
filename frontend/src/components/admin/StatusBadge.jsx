/** Green "active" / gray "inactive" pill used in admin tables. */
const StatusBadge = ({ active, activeText = 'Đang bán', inactiveText = 'Đã ẩn' }) => (
  <span
    className={`px-2.5 py-1 rounded-full text-xs font-medium ${active
      ? 'bg-green-100 text-green-700'
      : 'bg-gray-100 text-gray-500'}`}
  >
    {active ? activeText : inactiveText}
  </span>
);

export default StatusBadge;
