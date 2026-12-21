import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';

/**
 * Table header that sorts the list on the server. sort is "field,asc" | "field,desc" | ''.
 * Clicking cycles asc -> desc -> asc on the field (another field starts with `first`).
 */
const SortHeader = ({ field, label, sort, onSort, first = 'asc', align = 'left', className = '' }) => {
  const [currentField, direction] = (sort || '').split(',');
  const active = currentField === field;
  const next = active ? (direction === 'asc' ? 'desc' : 'asc') : first;
  const Icon = !active ? ArrowUpDown : direction === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th className={`px-4 py-3.5 font-semibold ${align === 'right' ? 'text-right' : ''} ${className}`}
      aria-sort={active ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => onSort(`${field},${next}`)}
        className={`inline-flex items-center gap-1 hover:text-gray-900 ${active ? 'text-gray-900' : ''}`}>
        {label}
        <Icon className={`w-3.5 h-3.5 ${active ? 'text-primary-600' : 'text-gray-300'}`} />
      </button>
    </th>
  );
};

export default SortHeader;
