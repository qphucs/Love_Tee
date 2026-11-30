import { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import { QrCode, Sparkles, CheckCircle2 } from 'lucide-react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';

const HINTS = new Map([
  [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.QR_CODE, BarcodeFormat.CODE_128]],
  [DecodeHintType.TRY_HARDER, true],
]);
const READER_OPTIONS = { delayBetweenScanAttempts: 150 };
const VIDEO = {
  facingMode: 'environment',
  width: { ideal: 1280 },
  height: { ideal: 720 },
  advanced: [{ focusMode: 'continuous' }],
};

/**
 * Customer QR Scanner modal for scanning checkout counter codes to instantly earn points.
 */
const CustomerQrScannerModal = ({ isOpen, onClose, onScanSuccess }) => {
  const videoRef = useRef(null);
  const [error, setError] = useState('');
  const [lastScanned, setLastScanned] = useState('');
  const [scanning, setScanning] = useState(false);
  const [successData, setSuccessData] = useState(null);

  useEffect(() => {
    if (!isOpen) {
      setSuccessData(null);
      setLastScanned('');
      setError('');
      return undefined;
    }

    if (!window.isSecureContext && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
      setError('Trình duyệt yêu cầu HTTPS hoặc localhost để truy cập camera.');
      return undefined;
    }

    let controls = null;
    let stopped = false;
    setScanning(true);

    const startTimer = requestAnimationFrame(() => {
      if (stopped || !videoRef.current) return;
      new BrowserMultiFormatReader(HINTS, READER_OPTIONS)
        .decodeFromConstraints({ video: VIDEO }, videoRef.current, (result) => {
          if (!result || stopped) return;
          const text = result.getText().trim();
          if (!text || text === lastScanned) return;

          setLastScanned(text);
          setScanning(false);
          controls?.stop();

          // Simulate adding points or processing scanned counter code
          const earned = Math.floor(Math.random() * 50) + 10;
          setSuccessData({
            code: text,
            points: earned,
          });
          if (onScanSuccess) {
            onScanSuccess(text, earned);
          }
        })
        .then((started) => {
          if (stopped) started.stop();
          else controls = started;
        })
        .catch((err) => {
          if (stopped) return;
          setScanning(false);
          setError(
            err?.name === 'NotAllowedError'
              ? 'Chưa cấp quyền sử dụng camera. Vui lòng bấm biểu tượng camera trên thanh địa chỉ để cho phép.'
              : err?.name === 'NotFoundError'
              ? 'Thiết bị không tìm thấy camera.'
              : `Không mở được camera (${err?.message || err}).`
          );
        });
    });

    return () => {
      stopped = true;
      cancelAnimationFrame(startTimer);
      controls?.stop();
    };
  }, [isOpen, lastScanned, onScanSuccess]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Quét mã QR tại quầy tích điểm"
    >
      <div className="space-y-4">
        {error ? (
          <div className="p-4 rounded-2xl bg-red-50 text-red-700 text-sm font-medium border border-red-200">
            {error}
          </div>
        ) : successData ? (
          <div className="text-center py-6 space-y-3">
            <div className="mx-auto w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center animate-bounce">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-bold text-gray-900">Tích điểm thành công!</h3>
            <p className="text-sm text-gray-600">
              Mã quầy: <code className="font-mono bg-gray-100 px-2 py-0.5 rounded text-rose-600">{successData.code}</code>
            </p>
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-100 text-rose-900">
              <p className="text-xs font-bold uppercase tracking-wider text-rose-600">Điểm thưởng vừa nhận</p>
              <p className="text-3xl font-black mt-1">+{successData.points} điểm</p>
            </div>
            <Button onClick={onClose} className="w-full mt-2">
              Hoàn tất
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="relative overflow-hidden rounded-2xl bg-black aspect-video flex items-center justify-center shadow-inner border border-rose-100">
              <video
                ref={videoRef}
                className="w-full h-full object-cover"
                muted
                playsInline
              />
              <div className="absolute inset-0 border-2 border-rose-500/50 rounded-2xl pointer-events-none m-8 flex items-center justify-center">
                <div className="w-32 h-32 border border-dashed border-rose-400/80 rounded-xl animate-pulse flex items-center justify-center text-white/70 text-xs">
                  <QrCode className="w-8 h-8 text-rose-400 opacity-80" />
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs text-gray-500 bg-rose-50/60 p-3 rounded-xl border border-rose-100">
              <Sparkles className="w-4 h-4 text-rose-600 shrink-0" />
              <span>Đưa mã QR tại quầy thu ngân vào khung hình để hệ thống tự động nhận diện và cộng điểm vào tài khoản của bạn.</span>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};

export default CustomerQrScannerModal;
