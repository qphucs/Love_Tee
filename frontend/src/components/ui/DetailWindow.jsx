import { Eye } from 'lucide-react';
import Modal from './Modal';

/** Last cell of a table row: the eye icon that opens the row's details in a window (not under the row). */
export const ViewDetailCell = ({ label, onClick }) => (
  <td className="w-12 px-2 py-3 text-right">
    <button type="button" onClick={onClick} title="Xem chi tiết" aria-label={`Xem chi tiết ${label}`}
      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-warm-500 hover:bg-warm-100 hover:text-warm-900">
      <Eye className="h-4 w-4" aria-hidden="true" />
    </button>
  </td>
);

/** Small window with the details of one row; closes with the Đóng button, Escape or the backdrop. */
export const DetailWindow = ({ open, title, description, onClose, children }) => (
  <Modal open={open} size="md" onClose={onClose} title={title} description={description}
    footer={(
      <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-gray-200 text-sm text-gray-600">Đóng</button>
    )}>
    {children}
  </Modal>
);

/** Grid of small figures in the window: [[label, value], ...]; falsy entries are skipped. */
export const DetailFigures = ({ items }) => (
  <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
    {items.filter(Boolean).map(([label, value]) => (
      <div key={label} className="rounded-xl bg-warm-50 px-3 py-2">
        <dt className="text-xs text-warm-500">{label}</dt>
        <dd className="mt-0.5 text-sm font-semibold text-warm-900 tabular-nums break-words">{value ?? '—'}</dd>
      </div>
    ))}
  </dl>
);
