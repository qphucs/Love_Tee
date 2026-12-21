import { Edit3, Eye } from 'lucide-react';

/**
 * Chức năng của một dòng trong bảng quản trị: nút Chi tiết và nút Sửa.
 * Bấm không kéo theo việc mở dòng (stopPropagation), vì nhiều bảng mở chi tiết khi bấm cả dòng.
 * onEdit không truyền thì không hiện nút Sửa (bảng chỉ xem).
 */
const RowActions = ({ onDetail, onEdit, label = '' }) => {
  const stop = (handler) => (event) => { event.stopPropagation(); handler(); };
  return (
    <div className="flex items-center justify-end gap-2 whitespace-nowrap">
      {onDetail && (
        <button type="button" onClick={stop(onDetail)} aria-label={`Chi tiết ${label}`.trim()}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50">
          <Eye className="w-3.5 h-3.5" aria-hidden="true" /> Chi tiết
        </button>
      )}
      {onEdit && (
        <button type="button" onClick={stop(onEdit)} aria-label={`Sửa ${label}`.trim()}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-primary-600 text-xs font-semibold text-white hover:bg-primary-700">
          <Edit3 className="w-3.5 h-3.5" aria-hidden="true" /> Sửa
        </button>
      )}
    </div>
  );
};

export default RowActions;
