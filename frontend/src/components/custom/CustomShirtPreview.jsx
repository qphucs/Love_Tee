import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { CANVAS_HEIGHT, CANVAS_WIDTH, isCanvasExportable, renderShirt } from './shirtRendering';
import { assetUrl } from '../../services/apiClient';

const SIZE_CLASSES = { xs: 'w-14', sm: 'w-28', md: 'w-56', lg: 'w-full max-w-sm' };

/**
 * Canvas mockup of one shirt (customer design page, request pages, admin).
 * Props: color (variant colour name), item { customType, placement, textContent, fontStyle, textColor,
 * imageSrc, previewUrl }, view 'front' | 'back', size 'xs' | 'sm' | 'md' | 'lg'.
 * preferPreviewImage: read-only pages show the PNG the customer saw (previewUrl) instead of redrawing.
 * Ref API: toBlob(view?) -> PNG Blob for upload, toDataUrl(view?) -> data URL for download, canExport().
 */
const CustomShirtPreview = ({
  ref,
  color,
  item,
  view = 'front',
  size = 'md',
  preferPreviewImage = false,
  onExportableChange,
  className = '',
  label,
}) => {
  const canvasRef = useRef(null);
  const [exportable, setExportable] = useState(true);
  const [failed, setFailed] = useState(false);
  const usePreviewImage = preferPreviewImage && item?.previewUrl;

  // Debounced redraw (100 ms) when the design changes; outdated async renders are ignored.
  useEffect(() => {
    if (usePreviewImage || !canvasRef.current) return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const offscreen = document.createElement('canvas');
      try {
        await renderShirt(offscreen, { color, item, view, scale: Math.min(window.devicePixelRatio || 1, 2) });
        if (cancelled || !canvasRef.current) return;
        const target = canvasRef.current;
        target.width = offscreen.width;
        target.height = offscreen.height;
        target.getContext('2d').drawImage(offscreen, 0, 0);
        const canExport = isCanvasExportable(offscreen);
        setExportable(canExport);
        setFailed(false);
        onExportableChange?.(canExport);
      } catch {
        if (!cancelled) setFailed(true);
      }
    }, 100);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [color, item, view, usePreviewImage, onExportableChange]);

  useImperativeHandle(ref, () => ({
    /** PNG (600 x 700) of the given view, for upload as the request preview. Rejects if the canvas is tainted. */
    async toBlob(exportView = view) {
      const canvas = document.createElement('canvas');
      await renderShirt(canvas, { color, item, view: exportView, scale: 1 });
      return new Promise((resolve, reject) => {
        try {
          canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Không xuất được ảnh demo'))), 'image/png');
        } catch (error) {
          reject(error);
        }
      });
    },
    async toDataUrl(exportView = view) {
      const canvas = document.createElement('canvas');
      await renderShirt(canvas, { color, item, view: exportView, scale: 1.5 });
      return canvas.toDataURL('image/png');
    },
    canExport: () => exportable,
  }), [color, item, view, exportable]);

  return (
    <figure className={`${SIZE_CLASSES[size] || SIZE_CLASSES.md} ${className}`}>
      {usePreviewImage ? (
        <img
          src={assetUrl(item.previewUrl)}
          alt={label || 'Ảnh demo áo custom'}
          className="w-full rounded-xl bg-white"
          style={{ aspectRatio: `${CANVAS_WIDTH} / ${CANVAS_HEIGHT}` }}
        />
      ) : (
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={label || 'Ảnh demo áo custom'}
          className="w-full h-auto rounded-xl bg-white"
          style={{ aspectRatio: `${CANVAS_WIDTH} / ${CANVAS_HEIGHT}` }}
        />
      )}
      {failed && <figcaption className="text-xs text-red-500 mt-1">Không vẽ được ảnh demo</figcaption>}
      {label && <figcaption className="text-xs text-center text-gray-500 mt-1">{label}</figcaption>}
    </figure>
  );
};

export default CustomShirtPreview;
