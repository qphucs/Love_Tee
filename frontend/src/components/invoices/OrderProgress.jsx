import { Check, XCircle } from 'lucide-react';
import { resolveOrderProgress } from '../../utils/orderProgress';

/**
 * Progress bar of an order through its statuses (Chờ xác nhận → … → Hoàn thành).
 * variant "compact": small dots joined by a line, for a row of the list (the status name is the tooltip of each dot);
 * variant "full": numbered squares with the step names, like the steps of the cart page, for the detail of an order.
 * A cancelled or refunded order shows its end state in red instead of a current step.
 */
const OrderProgress = ({ status, variant = 'compact', className = '' }) => {
  const { ended, steps } = resolveOrderProgress(status);

  if (variant === 'compact') {
    const label = ended || steps.find((step) => step.state === 'active')?.label || 'Hoàn thành';
    return (
      <div className={`inline-flex items-center whitespace-nowrap ${className}`} role="img" aria-label={`Tiến trình đơn: ${label}`}>
        {steps.map((step, index) => (
          <span key={step.code} className="inline-flex items-center">
            {index > 0 && <span className={`w-4 h-0.5 ${step.state === 'upcoming' || ended ? 'bg-gray-200' : 'bg-emerald-400'}`} />}
            <span title={step.label}
              className={`w-3.5 h-3.5 rounded-full flex items-center justify-center ${
                ended ? 'bg-gray-200'
                  : step.state === 'done' ? 'bg-emerald-500'
                    : step.state === 'active' ? 'bg-primary-600 ring-2 ring-primary-200' : 'bg-gray-200'}`}>
              {step.state === 'done' && !ended && <Check className="w-2.5 h-2.5 text-white" strokeWidth={4} aria-hidden="true" />}
            </span>
          </span>
        ))}
        {ended && <span className="ml-2 text-xs font-medium text-red-600">{ended}</span>}
      </div>
    );
  }

  return (
    <div className={`rounded-3xl border border-gray-100 bg-white p-5 shadow-sm ${className}`}>
      {ended && (
        <p className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-red-700 bg-red-50 rounded-xl px-3 py-1.5">
          <XCircle className="w-4 h-4" aria-hidden="true" /> {ended}
        </p>
      )}
      <ol className="flex items-start" aria-label="Tiến trình đơn hàng">
        {steps.map((step, index) => (
          <li key={step.code} className="flex-1 flex flex-col items-center relative min-w-0">
            {index > 0 && (
              <span className={`absolute top-4 right-1/2 w-full h-1 -translate-y-1/2 rounded ${
                ended || step.state === 'upcoming' ? 'bg-gray-200' : 'bg-emerald-400'}`} aria-hidden="true" />
            )}
            <span aria-current={step.state === 'active' ? 'step' : undefined}
              className={`relative z-10 w-8 h-8 rounded-lg flex items-center justify-center text-sm font-bold ${
                ended ? 'bg-gray-100 text-gray-400'
                  : step.state === 'done' ? 'bg-emerald-500 text-white'
                    : step.state === 'active' ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-500'}`}>
              {step.state === 'done' && !ended ? <Check className="w-4 h-4" strokeWidth={3} aria-hidden="true" /> : index + 1}
            </span>
            <span className={`mt-2 text-xs text-center px-1 ${
              !ended && step.state === 'active' ? 'font-semibold text-primary-600' : ended || step.state === 'upcoming' ? 'text-gray-400' : 'text-gray-700'}`}>
              {step.label}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
};

export default OrderProgress;
