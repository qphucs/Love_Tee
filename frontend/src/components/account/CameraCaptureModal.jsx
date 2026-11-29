import { useRef, useState, useEffect } from 'react';
import { Camera, Loader2, X, RefreshCw } from 'lucide-react';
import { Button } from '../ui';
import Modal from '../ui/Modal';
import useToast from '../../hooks/useToast';

const CameraCaptureModal = ({ open, onClose, onCapture }) => {
  const toast = useToast();
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [stream, setStream] = useState(null);
  const [capturing, setCapturing] = useState(false);
  const [cameraError, setCameraError] = useState(null);

  useEffect(() => {
    if (open) {
      setCameraError(null);
      navigator.mediaDevices?.getUserMedia?.({ video: { width: { ideal: 640 }, height: { ideal: 640 }, facingMode: 'user' } })
        .then((mediaStream) => {
          setStream(mediaStream);
          if (videoRef.current) {
            videoRef.current.srcObject = mediaStream;
          }
        })
        .catch((err) => {
          console.error('Camera access error:', err);
          setCameraError('Không thể truy cập camera. Vui lòng kiểm tra quyền hoặc chọn tải ảnh lên.');
        });
    } else {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
        setStream(null);
      }
    }
    return () => {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [open]);

  const handleCapture = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    setCapturing(true);
    try {
      const width = video.videoWidth || 640;
      const height = video.videoHeight || 640;
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0, width, height);

      canvas.toBlob((blob) => {
        if (!blob) {
          toast.error('Không thể chụp ảnh từ camera.');
          setCapturing(false);
          return;
        }
        const file = new File([blob], 'camera-avatar.jpg', { type: 'image/jpeg' });
        if (stream) {
          stream.getTracks().forEach((track) => track.stop());
          setStream(null);
        }
        onCapture(file);
        setCapturing(false);
        onClose();
      }, 'image/jpeg', 0.9);
    } catch (err) {
      console.error(err);
      toast.error('Lỗi khi chụp ảnh.');
      setCapturing(false);
    }
  };

  return (
    <Modal open={open} title="Chụp ảnh đại diện bằng Camera" size="md" onClose={onClose}>
      <div className="space-y-4">
        {cameraError ? (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-center text-amber-800 text-sm">
            <p>{cameraError}</p>
          </div>
        ) : (
          <div className="relative rounded-2xl overflow-hidden bg-black aspect-square flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover transform -scale-x-100"
            />
            {capturing && (
              <div className="absolute inset-0 bg-white/40 backdrop-blur-xs flex items-center justify-center">
                <Loader2 className="w-8 h-8 text-primary-600 animate-spin" />
              </div>
            )}
          </div>
        )}

        <canvas ref={canvasRef} className="hidden" />

        <div className="flex items-center justify-end gap-3 pt-2">
          <Button variant="ghost" onClick={onClose}>Hủy</Button>
          {!cameraError && (
            <Button icon={Camera} loading={capturing} onClick={handleCapture}>
              Chụp ảnh ngay
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
};

export default CameraCaptureModal;
