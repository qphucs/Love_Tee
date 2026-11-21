import { useEffect, useRef, useState } from 'react';
import { ZoomIn, ZoomOut } from 'lucide-react';
import { Button, Modal } from '../ui';

const VIEW = 280; // size of the square window on screen (px)
const OUTPUT = 512; // size of the uploaded picture (px)

/**
 * Square crop of the chosen picture: drag to move, slider to zoom. onDone(file) receives a 512x512 JPEG
 * (the backend still checks the real content, size and dimensions).
 */
const AvatarCropper = ({ source, onCancel, onDone, busy = false }) => {
  const [image, setImage] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const drag = useRef(null);

  useEffect(() => {
    if (!source) return undefined;
    const url = URL.createObjectURL(source);
    const img = new Image();
    img.onload = () => {
      const fit = VIEW / Math.min(img.width, img.height);
      setImage(img);
      setZoom(1);
      // centered: the shorter side fills the window
      setOffset({ x: (VIEW - img.width * fit) / 2, y: (VIEW - img.height * fit) / 2 });
    };
    img.src = url;
    return () => URL.revokeObjectURL(url);
  }, [source]);

  // the shorter side fills the window at zoom 1
  const base = image ? VIEW / Math.min(image.width, image.height) : 1;
  const scale = base * zoom;
  const width = image ? image.width * scale : 0;
  const height = image ? image.height * scale : 0;

  const clamp = (next) => ({
    x: Math.min(0, Math.max(VIEW - width, next.x)),
    y: Math.min(0, Math.max(VIEW - height, next.y)),
  });
  const position = clamp(offset);

  const startDrag = (event) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX - position.x, y: event.clientY - position.y };
  };
  const move = (event) => {
    if (!drag.current) return;
    setOffset(clamp({ x: event.clientX - drag.current.x, y: event.clientY - drag.current.y }));
  };
  const stopDrag = () => {
    drag.current = null;
  };
  const changeZoom = (next) => {
    // keep the center of the window where it is
    const center = { x: (VIEW / 2 - position.x) / scale, y: (VIEW / 2 - position.y) / scale };
    const nextScale = base * next;
    setZoom(next);
    setOffset({ x: VIEW / 2 - center.x * nextScale, y: VIEW / 2 - center.y * nextScale });
  };

  const done = () => {
    const canvas = document.createElement('canvas');
    canvas.width = OUTPUT;
    canvas.height = OUTPUT;
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, OUTPUT, OUTPUT);
    const sourceSize = VIEW / scale;
    context.drawImage(image, -position.x / scale, -position.y / scale, sourceSize, sourceSize, 0, 0, OUTPUT, OUTPUT);
    canvas.toBlob((blob) => {
      if (blob) onDone(new File([blob], 'avatar.jpg', { type: 'image/jpeg' }));
    }, 'image/jpeg', 0.9);
  };

  return (
    <Modal open={Boolean(source)} size="sm" title="Cắt ảnh đại diện" description="Kéo để chọn vùng ảnh, dùng thanh trượt để phóng to."
      onClose={onCancel} closeDisabled={busy}
      footer={(
        <>
          <Button variant="outline" onClick={onCancel} disabled={busy}>Huỷ</Button>
          <Button onClick={done} loading={busy} disabled={!image}>Lưu ảnh</Button>
        </>
      )}>
      <div className="flex flex-col items-center gap-4">
        <div className="relative overflow-hidden rounded-2xl bg-warm-100 touch-none cursor-grab active:cursor-grabbing select-none"
          style={{ width: VIEW, height: VIEW }}
          onPointerDown={startDrag} onPointerMove={move} onPointerUp={stopDrag} onPointerCancel={stopDrag}>
          {image && (
            <img src={image.src} alt="" draggable={false} className="absolute max-w-none pointer-events-none"
              style={{ width, height, left: position.x, top: position.y }} />
          )}
          {/* round preview of how it shows in the header */}
          <div className="absolute inset-0 pointer-events-none rounded-full ring-[999px] ring-black/35" aria-hidden="true" />
        </div>
        <label className="flex items-center gap-3 w-full max-w-[280px]">
          <ZoomOut className="w-4 h-4 text-warm-500" aria-hidden="true" />
          <input type="range" min="1" max="3" step="0.01" value={zoom} onChange={(event) => changeZoom(Number(event.target.value))}
            className="flex-1 accent-primary-600" aria-label="Phóng to ảnh" />
          <ZoomIn className="w-4 h-4 text-warm-500" aria-hidden="true" />
        </label>
      </div>
    </Modal>
  );
};

export default AvatarCropper;
