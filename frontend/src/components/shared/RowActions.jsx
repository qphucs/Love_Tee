import { Edit3, Eye } from 'lucide-react';

const TONES = {
  default: 'border-gray-200 text-gray-700 hover:bg-gray-50',
  danger: 'border-red-200 text-red-600 hover:bg-red-50',
  ok: 'border-green-200 text-green-700 hover:bg-green-50',
};

/**
 * Chức năng của một dòng trong bảng quản trị: nút Chi tiết, nút Sửa, rồi các nút phụ (extra).
 * Bấm không kéo theo việc mở dòng (stopPropagation), vì nhiều bảng mở chi tiết khi bấm cả dòng.
 * onEdit không truyền thì không hiện nút Sửa (bảng chỉ xem).
 * extra: [{ key, label, icon: Icon, onClick, tone: 'default' | 'danger' | 'ok', disabled }] — nút chỉ có biểu tượng, chữ ở title.
 */
const RowActions = ({ onDetail, onEdit, label = '', extra = [] }) => {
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
      {extra.filter(Boolean).map(({ key, label: text, icon: Icon, onClick, tone = 'default', disabled }) => (
        <button key={key || text} type="button" onClick={stop(onClick)} disabled={disabled} title={text} aria-label={`${text} ${label}`.trim()}
          className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border disabled:opacity-40 ${TONES[tone] || TONES.default}`}>
          <Icon className="w-4 h-4" aria-hidden="true" />
        </button>
      ))}
    </div>
  );
};

export default RowActions;
