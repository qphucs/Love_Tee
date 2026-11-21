/** Active / inactive pill of the admin tables: a coloured dot and the words (never the colour alone). */
const StatusBadge = ({ active, activeText = 'Đang bán', inactiveText = 'Đã ẩn' }) => (
  <span
    className={`inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 py-1 rounded-full text-xs font-medium ${active
      ? 'bg-green-100 text-green-700'
      : 'bg-gray-100 text-gray-500'}`}
  >
    <span className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-green-600' : 'bg-gray-400'}`} aria-hidden="true" />
    {active ? activeText : inactiveText}
  </span>
);

export default StatusBadge;
