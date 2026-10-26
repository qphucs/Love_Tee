import { forwardRef } from 'react';

export const Table = forwardRef(({ children, className = '', containerClassName = '', ...props }, ref) => (
  <div className={`w-full overflow-x-auto rounded-[12px] border border-warm-200/80 bg-white shadow-xs ${containerClassName}`}>
    <table ref={ref} className={`w-full text-left text-sm text-warm-800 border-collapse ${className}`} {...props}>
      {children}
    </table>
  </div>
));
Table.displayName = 'Table';

export const TableHeader = forwardRef(({ children, className = '', sticky = false, ...props }, ref) => (
  <thead
    ref={ref}
    className={`bg-warm-50/80 border-b border-warm-200 text-xs font-semibold uppercase tracking-wider text-warm-600 ${
      sticky ? 'sticky top-0 z-10 backdrop-blur-xs' : ''
    } ${className}`}
    {...props}
  >
    {children}
  </thead>
));
TableHeader.displayName = 'TableHeader';

export const TableBody = forwardRef(({ children, className = '', ...props }, ref) => (
  <tbody ref={ref} className={`divide-y divide-warm-100/80 font-normal ${className}`} {...props}>
    {children}
  </tbody>
));
TableBody.displayName = 'TableBody';

export const TableRow = forwardRef(({ children, hover = true, className = '', onClick, ...props }, ref) => (
  <tr
    ref={ref}
    onClick={onClick}
    className={`
      transition-colors duration-150 ease-out
      ${hover ? 'hover:bg-warm-50/70' : ''}
      ${onClick ? 'cursor-pointer' : ''}
      ${className}
    `}
    {...props}
  >
    {children}
  </tr>
));
TableRow.displayName = 'TableRow';

export const TableHead = forwardRef(({ children, numeric = false, className = '', ...props }, ref) => (
  <th
    ref={ref}
    className={`py-3.5 px-4 select-none ${numeric ? 'text-right tabular-nums' : 'text-left'} ${className}`}
    {...props}
  >
    {children}
  </th>
));
TableHead.displayName = 'TableHead';

export const TableCell = forwardRef(({ children, numeric = false, className = '', ...props }, ref) => (
  <td
    ref={ref}
    className={`py-3 px-4 text-warm-800 ${numeric ? 'text-right tabular-nums' : 'text-left'} ${className}`}
    {...props}
  >
    {children}
  </td>
));
TableCell.displayName = 'TableCell';

export const TableEmpty = ({ colSpan, message = 'Không có dữ liệu', icon: Icon, children }) => (
  <tr>
    <td colSpan={colSpan} className="py-12 px-4 text-center text-warm-400">
      <div className="flex flex-col items-center justify-center gap-2">
        {Icon && <Icon className="w-8 h-8 text-warm-300 stroke-[1.5]" aria-hidden="true" />}
        <p className="text-sm font-medium text-warm-500">{message}</p>
        {children}
      </div>
    </td>
  </tr>
);

export default Table;
