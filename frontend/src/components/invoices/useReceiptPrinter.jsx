import { useCallback, useState } from 'react';
import desktop from '../../services/desktop';

/**
 * Printing a POS receipt: straight to the thermal printer inside the LoveTee POS app, window.print() in a browser
 * (the Receipt component prints itself on 80 mm paper). status: null | { busy } | { ok, text } | { error }.
 */
export default function useReceiptPrinter() {
  const [status, setStatus] = useState(null);

  const print = useCallback(async (detail, reason = 'manual') => {
    if (!desktop.available) {
      if (reason === 'manual') window.print();
      return;
    }
    setStatus({ busy: true });
    const result = await desktop.printReceipt(detail, reason);
    if (result.skipped) setStatus(null);
    else if (result.ok) setStatus({ ok: true, text: result.message || 'Đã gửi hoá đơn ra máy in' });
    else setStatus({ error: result.message || 'Không in được hoá đơn' });
  }, []);

  const reset = useCallback(() => setStatus(null), []);

  return { print, status, reset, direct: desktop.available };
}

/** One line under the receipt: printing, printed or the printer error. */
export const PrintStatus = ({ status }) => {
  if (!status) return null;
  if (status.busy) return <p className="mt-3 text-sm text-gray-500 text-center">Đang in hoá đơn...</p>;
  if (status.error) return <p className="mt-3 text-sm text-red-600 text-center" role="alert">{status.error}</p>;
  return <p className="mt-3 text-sm text-green-700 text-center">{status.text}</p>;
};
