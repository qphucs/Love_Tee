import { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, CheckCircle2, Copy, CheckCheck, Package, Truck, AlertTriangle, ExternalLink } from 'lucide-react';
import { resolveShipmentProgress } from '../../utils/shipmentStatus';

const STEP_ICONS = {
  processing: Package,
  shipped: Truck,
  delivered: CheckCircle2,
};

/**
 * ShipmentTracker Component
 *
 * Renders a step-progress bar and shipment status indicator for an order:
 * Processing -> Shipped -> Delivered
 *
 * @param {Object} props
 * @param {Object} props.invoice - The invoice / order data object from backend
 * @param {string} [props.className] - Optional custom CSS class
 */
const ShipmentTracker = ({ invoice, className = '' }) => {
  const [copied, setCopied] = useState(false);
  const progress = resolveShipmentProgress(invoice);

  const copyTrackingCode = () => {
    if (!invoice?.trackingCode) return;
    navigator.clipboard.writeText(invoice.trackingCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // If order was cancelled
  if (progress.isCancelled) {
    return (
      <div className={`rounded-3xl border border-red-100 bg-red-50/50 p-6 ${className}`}>
        <div className="flex items-center gap-3 text-red-700">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-red-100 text-red-600">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-semibold text-red-900">Tiến trình vận chuyển đã dừng</h3>
            <p className="text-xs text-red-600 mt-0.5">
              {progress.statusText} — Kiện hàng không tiếp tục giao do đơn hàng đã kết thúc.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`rounded-3xl border border-gray-100 bg-white p-6 shadow-sm ${className}`}>
      {/* Header with carrier and tracking info */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-6 border-b border-gray-100">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-primary-600 bg-primary-50 px-2.5 py-1 rounded-full">
            Theo dõi vận chuyển
          </span>
          <h3 className="text-lg font-bold text-gray-900 mt-2 flex items-center gap-2">
            <span>Trạng thái:</span>
            <span className="text-primary-600">{progress.statusText}</span>
          </h3>
        </div>

        {/* Carrier & Tracking Code */}
        {(invoice?.carrierName || invoice?.trackingCode) && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {invoice.carrierName && (
              <span className="font-medium text-gray-700 bg-gray-50 border border-gray-200/80 rounded-xl px-3 py-1.5 flex items-center gap-1.5">
                <Truck className="w-4 h-4 text-gray-500" />
                {invoice.carrierName}
              </span>
            )}
            {invoice.trackingCode && (
              <button
                type="button"
                onClick={copyTrackingCode}
                title="Sao chép mã vận đơn"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-primary-200 bg-primary-50/60 font-mono text-xs font-semibold text-primary-700 hover:bg-primary-100 transition-colors"
              >
                <span>{invoice.trackingCode}</span>
                {copied ? <CheckCheck className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-primary-500" />}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Step Progress Bar */}
      <div className="pt-8 pb-4">
        {/* Progress Tracker Container */}
        <div className="relative">
          {/* Background Track Line */}
          <div className="absolute left-8 right-8 top-5 hidden md:block h-1.5 bg-gray-100 -translate-y-1/2 rounded-full overflow-hidden">
            {/* Filled Progress Indicator */}
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${progress.progressPercent}%` }}
              transition={{ duration: 0.8, ease: 'easeOut' }}
              className="h-full bg-gradient-to-r from-primary-500 to-emerald-500 rounded-full"
            />
          </div>

          {/* Steps List */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-4 relative z-10">
            {progress.steps.map((stepItem) => {
              const Icon = STEP_ICONS[stepItem.key] || Package;
              const isCompleted = stepItem.status === 'completed';
              const isActive = stepItem.status === 'active';

              return (
                <div key={stepItem.key} className="flex md:flex-col items-start md:items-center gap-4 md:gap-3 text-left md:text-center">
                  {/* Step Icon Badge */}
                  <div className="relative shrink-0">
                    <div
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center transition-all duration-300 ${
                        isCompleted
                          ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/25'
                          : isActive
                          ? 'bg-primary-600 text-white shadow-lg shadow-primary-500/30 ring-4 ring-primary-100'
                          : 'bg-gray-100 text-gray-400 border border-gray-200'
                      }`}
                    >
                      {isCompleted ? <Check className="w-5 h-5 stroke-[2.5]" /> : <Icon className="w-5 h-5" />}
                    </div>

                    {/* Active pulse effect */}
                    {isActive && (
                      <span className="absolute -top-1 -right-1 flex h-3 w-3">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-3 w-3 bg-primary-600"></span>
                      </span>
                    )}
                  </div>

                  {/* Step Labels */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center md:justify-center gap-1.5">
                      <span className={`text-sm font-bold ${isActive ? 'text-primary-700' : isCompleted ? 'text-gray-900' : 'text-gray-400'}`}>
                        {stepItem.label}
                      </span>
                      <span className="text-xs text-gray-400 font-medium hidden sm:inline">
                        ({stepItem.sublabel})
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 mt-1 leading-relaxed max-w-xs md:mx-auto">
                      {stepItem.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ShipmentTracker;
