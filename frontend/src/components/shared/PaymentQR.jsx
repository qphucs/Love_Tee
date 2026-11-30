import { useState, useEffect } from 'react';
import { Copy, Check, QrCode, Loader2 } from 'lucide-react';
import { formatCurrency } from '../../utils/formatCurrency';
import { copyText } from '../../utils/shareText';

const PaymentQR = ({
  amount = 0,
  content = 'LOVETEE',
  bankName = 'MB Bank (Quân Đội)',
  accountNumber = '998877665544',
  accountHolder = 'LOVETEE SHOP',
  title = 'Mã QR chuyển khoản VNPay / VietQR',
  onSimulate = null,
  simulating = false,
  simulateLabel = 'Khách hàng demo chuyển khoản',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [copiedField, setCopiedField] = useState(null);

  const safeAmount = Math.max(0, Math.round(Number(amount) || 0));
  const safeContent = encodeURIComponent(content || 'LOVETEE');
  const qrUrl = `https://api.vietqr.io/image/970436-${accountNumber}-compact.jpg?amount=${safeAmount}&addInfo=${safeContent}&accountName=${encodeURIComponent(accountHolder)}`;

  useEffect(() => {
    setImgFailed(false);
  }, [qrUrl]);

  const handleCopy = (text, field) => {
    copyText(text, `Đã sao chép ${field}`);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  return (
    <div className={`bg-white rounded-3xl border border-pink-200 p-6 shadow-sm ${className}`}>
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          <QrCode className="w-5 h-5 text-pink-600" />
          <h3 className="font-bold text-gray-900 text-base">{title}</h3>
        </div>
        {onSimulate && (
          <button
            type="button"
            onClick={onSimulate}
            disabled={simulating}
            className="px-3.5 py-1.5 rounded-xl border border-dashed border-pink-400 bg-pink-50/70 text-pink-700 text-xs font-semibold hover:bg-pink-100 transition inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs"
          >
            {simulating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
            <span>{simulating ? 'Đang xác nhận...' : simulateLabel}</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-6 items-center">
        <div className="text-center">
          <div className="w-[200px] h-[200px] mx-auto bg-gray-50 rounded-2xl border border-gray-200 flex items-center justify-center p-2 relative">
            {!imgFailed && qrUrl ? (
              <img
                src={qrUrl}
                alt={`Mã QR thanh toán ${formatCurrency(amount)}`}
                className="w-full h-full object-contain rounded-xl bg-white"
                onError={() => setImgFailed(true)}
              />
            ) : (
              <span className="text-xs text-gray-400 px-2">Quét STK {accountNumber} · {formatCurrency(amount)}</span>
            )}
          </div>
          <p className="mt-2 text-xs text-gray-500">Quét bằng app ngân hàng / VNPay</p>
        </div>

        <div className="space-y-3 text-sm">
          <div className="bg-pink-50/50 border border-pink-100 rounded-2xl p-4 space-y-2">
            <div className="flex justify-between items-center text-xs">
              <span className="text-gray-500">Ngân hàng:</span>
              <span className="font-semibold text-gray-900">{bankName}</span>
            </div>
            <div className="flex justify-between items-center text-xs">
              <span className="text-gray-500">Số tài khoản:</span>
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-bold text-gray-900">{accountNumber}</span>
                <button
                  type="button"
                  onClick={() => handleCopy(accountNumber, 'số tài khoản')}
                  className="text-pink-600 hover:text-pink-700 p-1"
                  title="Sao chép số tài khoản"
                >
                  {copiedField === 'số tài khoản' ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
            <div className="flex justify-between items-center text-xs">
              <span className="text-gray-500">Chủ tài khoản:</span>
              <span className="font-semibold text-gray-900 uppercase">{accountHolder}</span>
            </div>
            <div className="flex justify-between items-center text-xs pt-2 border-t border-pink-100">
              <span className="text-gray-500">Số tiền:</span>
              <span className="font-bold text-pink-600 text-base">{formatCurrency(amount)}</span>
            </div>
            <div className="flex justify-between items-center text-xs pt-1">
              <span className="text-gray-500">Nội dung chuyển khoản:</span>
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-bold text-gray-900 bg-white px-2 py-0.5 rounded border border-pink-200">{content}</span>
                <button
                  type="button"
                  onClick={() => handleCopy(content, 'nội dung')}
                  className="text-pink-600 hover:text-pink-700 p-1"
                  title="Sao chép nội dung"
                >
                  {copiedField === 'nội dung' ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>
          <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3">
            Vui lòng nhập <strong>chính xác nội dung chuyển khoản</strong> để hệ thống xác nhận thanh toán tự động ngay lập tức.
          </p>
        </div>
      </div>
    </div>
  );
};

export default PaymentQR;
