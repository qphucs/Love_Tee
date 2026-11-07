import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import Card from './Card';

export const StatCard = ({
  icon: Icon,
  iconColor = 'text-primary-600 bg-primary-50',
  label,
  value,
  change,
  trend = 'neutral', // 'up' | 'down' | 'neutral'
  subtitle,
  className = '',
}) => {
  return (
    <Card className={`p-5 sm:p-6 ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-warm-500 mb-1">
            {label}
          </p>
          <p className="text-2xl sm:text-3xl font-bold text-warm-900 tracking-tight tabular-nums">
            {value}
          </p>
        </div>

        {Icon && (
          <div className={`w-11 h-11 rounded-[12px] flex items-center justify-center shrink-0 ${iconColor}`}>
            <Icon className="w-5 h-5 stroke-[2]" aria-hidden="true" />
          </div>
        )}
      </div>

      {(change !== undefined || subtitle) && (
        <div className="mt-4 pt-3 border-t border-warm-100 flex items-center justify-between text-xs text-warm-500">
          {change !== undefined && (
            <span
              className={`inline-flex items-center gap-1 font-semibold tabular-nums ${
                trend === 'up'
                  ? 'text-success-600'
                  : trend === 'down'
                  ? 'text-danger-600'
                  : 'text-warm-500'
              }`}
            >
              {trend === 'up' && <TrendingUp className="w-3.5 h-3.5 stroke-[2.5]" />}
              {trend === 'down' && <TrendingDown className="w-3.5 h-3.5 stroke-[2.5]" />}
              {trend === 'neutral' && <Minus className="w-3.5 h-3.5" />}
              {change}
            </span>
          )}

          {subtitle && <span className="truncate">{subtitle}</span>}
        </div>
      )}
    </Card>
  );
};

export default StatCard;
