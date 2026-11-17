import { Inbox } from 'lucide-react';

export const EmptyState = ({
  icon: Icon = Inbox,
  title = 'Không có dữ liệu',
  description,
  action,
  className = '',
}) => {
  return (
    <div
      className={`
        flex flex-col items-center justify-center text-center p-8 sm:p-12
        rounded-[20px] border border-dashed border-warm-200 bg-warm-50/50
        ${className}
      `}
    >
      <div className="w-14 h-14 rounded-2xl bg-white border border-warm-200/80 shadow-xs flex items-center justify-center text-warm-400 mb-4 shrink-0">
        <Icon className="w-7 h-7 stroke-[1.5]" aria-hidden="true" />
      </div>

      <h3 className="text-base font-semibold text-warm-900 mb-1">
        {title}
      </h3>

      {description && (
        <p className="text-xs sm:text-sm text-warm-500 max-w-sm mb-5 leading-normal">
          {description}
        </p>
      )}

      {action && (
        <div className="flex items-center gap-2">
          {action}
        </div>
      )}
    </div>
  );
};

export default EmptyState;
