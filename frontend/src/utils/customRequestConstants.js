// Labels, colours and helpers of the Custom Couple T-shirt feature (shared by customer and admin pages).

export const CUSTOM_STATUS = {
  submitted: { label: 'Chờ duyệt', badge: 'bg-amber-100 text-amber-700', dot: 'bg-amber-500' },
  reviewing: { label: 'Đang xem xét', badge: 'bg-sky-100 text-sky-700', dot: 'bg-sky-500' },
  revision_required: { label: 'Cần chỉnh sửa', badge: 'bg-orange-100 text-orange-700', dot: 'bg-orange-500' },
  approved: { label: 'Đã duyệt', badge: 'bg-emerald-100 text-emerald-700', dot: 'bg-emerald-500' },
  printing: { label: 'Đang in', badge: 'bg-violet-100 text-violet-700', dot: 'bg-violet-500' },
  completed: { label: 'Hoàn thành', badge: 'bg-green-100 text-green-700', dot: 'bg-green-600' },
  rejected: { label: 'Bị từ chối', badge: 'bg-red-100 text-red-700', dot: 'bg-red-500' },
  cancelled: { label: 'Đã hủy', badge: 'bg-gray-100 text-gray-600', dot: 'bg-gray-400' },
  expired: { label: 'Hết hạn báo giá', badge: 'bg-stone-200 text-stone-700', dot: 'bg-stone-500' },
};

/** Branches of the timeline drawn in their own colour. */
export const NEGATIVE_STATUSES = ['revision_required', 'rejected', 'expired', 'cancelled'];

export const CUSTOMER_TABS = [
  { key: 'all', label: 'Tất cả', statuses: [] },
  { key: 'waiting', label: 'Chờ duyệt', statuses: ['submitted', 'reviewing'] },
  { key: 'revision', label: 'Cần chỉnh sửa', statuses: ['revision_required'] },
  { key: 'approved', label: 'Đã duyệt', statuses: ['approved'] },
  { key: 'printing', label: 'Đang in', statuses: ['printing'] },
  { key: 'completed', label: 'Hoàn thành', statuses: ['completed'] },
  { key: 'closed', label: 'Đã hủy / Hết hạn / Từ chối', statuses: ['cancelled', 'expired', 'rejected'] },
];

export const ADMIN_TABS = [
  { key: 'all', label: 'Tất cả', statuses: [] },
  { key: 'submitted', label: 'Mới', statuses: ['submitted'] },
  { key: 'reviewing', label: 'Đang xem xét', statuses: ['reviewing'] },
  { key: 'revision_required', label: 'Cần chỉnh sửa', statuses: ['revision_required'] },
  { key: 'approved', label: 'Đã duyệt', statuses: ['approved'] },
  { key: 'printing', label: 'Đang in', statuses: ['printing'] },
  { key: 'completed', label: 'Hoàn thành', statuses: ['completed'] },
  { key: 'closed', label: 'Đã đóng', statuses: ['rejected', 'cancelled', 'expired'] },
];

export const CUSTOM_TYPE_LABELS = { print: 'In', embroidery: 'Thêu' };

export const PLACEMENT_LABELS = {
  front_center: 'Giữa ngực trước',
  chest_left: 'Ngực trái',
  back_center: 'Giữa lưng',
};

/** Mặt áo chứa vị trí in. */
export const PLACEMENT_VIEW = { front_center: 'front', chest_left: 'front', back_center: 'back' };

export const STAFF_ACTIONS = {
  START_REVIEW: { label: 'Tiếp nhận', status: 'reviewing' },
  APPROVE: { label: 'Duyệt mẫu', status: 'approved' },
  REQUEST_REVISION: { label: 'Yêu cầu chỉnh sửa', status: 'revision_required' },
  REJECT: { label: 'Từ chối', status: 'rejected' },
  START_PRINTING: { label: 'Bắt đầu in', status: 'printing' },
  COMPLETE: { label: 'Hoàn thành', status: 'completed' },
};

export const REVISION_SUGGESTIONS = [
  'Ảnh bị mờ, vui lòng gửi ảnh rõ nét hơn',
  'Chữ quá dài so với vị trí in, vui lòng rút gọn',
  'Nội dung không phù hợp để in ấn',
];

export const statusLabel = (status) => CUSTOM_STATUS[status]?.label || status;

/** Fallback Google Fonts data when options are not loaded yet (same keys as the backend). */
export const FALLBACK_FONTS = [
  { key: 'be_vietnam_pro', label: 'Be Vietnam Pro', cssFamily: "'Be Vietnam Pro', sans-serif" },
  { key: 'dancing_script', label: 'Dancing Script', cssFamily: "'Dancing Script', cursive" },
  { key: 'pacifico', label: 'Pacifico', cssFamily: "'Pacifico', cursive" },
  { key: 'playfair_display', label: 'Playfair Display', cssFamily: "'Playfair Display', serif" },
  { key: 'lobster', label: 'Lobster', cssFamily: "'Lobster', cursive" },
];
