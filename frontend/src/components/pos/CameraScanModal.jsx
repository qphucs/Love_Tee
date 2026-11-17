import { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import Modal from '../ui/Modal';

/** The same code read again within this time is the same item still in front of the camera, not a second one. */
const SAME_CODE_MS = 2000;
// only the codes a tag carries (QR, or a Code 128 barcode of the SKU), read harder; a frame tried every 100 ms
const HINTS = new Map([
  [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.QR_CODE, BarcodeFormat.CODE_128]],
  [DecodeHintType.TRY_HARDER, true],
]);
const READER_OPTIONS = { delayBetweenScanAttempts: 100 };
// a sharp picture: HD when the camera has it, focus kept on what is in front of it
const VIDEO = {
  facingMode: 'environment',
  width: { ideal: 1920 },
  height: { ideal: 1080 },
  advanced: [{ focusMode: 'continuous' }],
};

/**
 * "Quét mã" with the camera: reads QR codes and barcodes (the SKU printed on the tag) and hands each code to onCode,
 * which adds it to the cart like a code typed + Enter. The browser only gives the camera on localhost or HTTPS.
 */
const CameraScanModal = ({ open, onClose, onCode }) => {
  const videoRef = useRef(null);
  const onCodeRef = useRef(onCode);
  const [error, setError] = useState('');
  const [last, setLast] = useState('');
  useEffect(() => { onCodeRef.current = onCode; });

  useEffect(() => {
    if (!open) return undefined;
    setError('');
    setLast('');
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setError('Trình duyệt chỉ cho dùng camera khi mở trang bằng localhost hoặc HTTPS.');
      return undefined;
    }
    let controls = null;
    let stopped = false;
    let lastCode = '';
    let lastAt = 0;
    // the video element is mounted with the modal: wait one frame for it
    const start = requestAnimationFrame(() => {
      if (stopped || !videoRef.current) return;
      new BrowserMultiFormatReader(HINTS, READER_OPTIONS).decodeFromConstraints({ video: VIDEO }, videoRef.current, (result) => {
        if (!result) return;
        const code = result.getText().trim();
        const now = Date.now();
        if (!code || (code === lastCode && now - lastAt < SAME_CODE_MS)) return;
        lastCode = code;
        lastAt = now;
        setLast(code);
        onCodeRef.current(code);
      })
        .then((started) => { if (stopped) started.stop(); else controls = started; })
        .catch((err) => {
          if (stopped) return;
          setError(err?.name === 'NotAllowedError' ? 'Chưa cho phép dùng camera: bấm biểu tượng camera trên thanh địa chỉ để cho phép.'
            : err?.name === 'NotFoundError' ? 'Máy này không có camera.' : `Không mở được camera (${err?.message || err}).`);
        });
    });
    return () => {
      stopped = true;
      cancelAnimationFrame(start);
      controls?.stop();
    };
  }, [open]);

  return (
    <Modal open={open} size="md" title="Quét mã bằng camera" onClose={onClose}
      footer={<button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Xong</button>}>
      {error ? <p className="text-sm rounded-xl bg-red-50 text-red-700 px-3 py-2">{error}</p> : (
        <div className="space-y-2">
          <video ref={videoRef} className="w-full aspect-video rounded-xl bg-black object-cover" muted playsInline />
          <p className="text-xs text-gray-500">Đưa mã QR hoặc mã vạch SKU trên tem vào khung, cách camera 15–25 cm, giữ yên 1 giây. Mỗi lần đọc được, sản phẩm được thêm 1 cái vào giỏ.</p>
          {last && <p className="text-sm text-gray-700">Vừa quét: <span className="font-mono font-semibold">{last}</span></p>}
        </div>
      )}
    </Modal>
  );
};

export default CameraScanModal;
