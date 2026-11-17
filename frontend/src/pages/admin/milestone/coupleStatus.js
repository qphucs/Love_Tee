// couples.status labels for the admin pages.
export const COUPLE_STATUS = {
  active: { label: 'Đang bên nhau', className: 'bg-pink-100 text-pink-700' },
  pending: { label: 'Chờ chấp nhận', className: 'bg-amber-100 text-amber-700' },
  declined: { label: 'Bị từ chối', className: 'bg-red-50 text-red-600' },
  cancelled: { label: 'Đã hủy lời mời', className: 'bg-gray-100 text-gray-500' },
  expired: { label: 'Lời mời hết hạn', className: 'bg-gray-100 text-gray-500' },
  archived: { label: 'Đã kết thúc', className: 'bg-gray-100 text-gray-500' },
};

// couple_milestone_rewards.status
export const REWARD_STATUS = { achieved: 'Chờ nhận', claimed: 'Đã nhận', expired: 'Hết hiệu lực' };
