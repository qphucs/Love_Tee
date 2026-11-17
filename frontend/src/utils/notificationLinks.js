import {
  Bell, CheckCircle2, Paintbrush, PencilLine, Printer, Receipt, RotateCcw, Timer, XCircle, Gift, Wallet,
} from 'lucide-react';

/** Icon and colour per notification type. */
export const NOTIFICATION_STYLE = {
  custom_submitted: { icon: Paintbrush, className: 'bg-amber-100 text-amber-600' },
  custom_resubmitted: { icon: RotateCcw, className: 'bg-amber-100 text-amber-600' },
  custom_approved: { icon: CheckCircle2, className: 'bg-emerald-100 text-emerald-600' },
  custom_revision_required: { icon: PencilLine, className: 'bg-orange-100 text-orange-600' },
  custom_rejected: { icon: XCircle, className: 'bg-red-100 text-red-600' },
  custom_printing: { icon: Printer, className: 'bg-violet-100 text-violet-600' },
  custom_completed: { icon: CheckCircle2, className: 'bg-green-100 text-green-600' },
  custom_expired: { icon: Timer, className: 'bg-stone-200 text-stone-600' },
  custom_cancelled: { icon: XCircle, className: 'bg-gray-100 text-gray-600' },
  custom_inquiry_submitted: { icon: Paintbrush, className: 'bg-amber-100 text-amber-600' },
  custom_inquiry_accepted: { icon: CheckCircle2, className: 'bg-emerald-100 text-emerald-600' },
  custom_inquiry_cancelled: { icon: XCircle, className: 'bg-red-100 text-red-600' },
  invoice_status: { icon: Receipt, className: 'bg-sky-100 text-sky-600' },
  milestone_reward: { icon: Gift, className: 'bg-pink-100 text-pink-600' },
  system: { icon: Bell, className: 'bg-gray-100 text-gray-600' },
  wallet: { icon: Wallet, className: 'bg-rose-100 text-rose-600' },
};

/** Page opened when a notification is clicked (rule 3.8), depending on the area of the viewer. */
export function notificationLink(notification, isAdmin) {
  const id = notification.refId;
  if (id) {
    switch (notification.refType) {
      case 'custom_inquiry':
        return isAdmin ? `/admin/custom?id=${id}` : `/me/custom/${id}`;
      case 'invoice':
        return isAdmin ? `/admin/invoices?id=${id}` : `/me/orders/${id}`;
      case 'customer_voucher':
        return isAdmin ? null : '/me/vouchers';
      // Ví LoveTee: the customer's own pages, or "Ví & giao dịch" for the admin
      case 'wallet_topup':
        return isAdmin ? '/admin/wallet?tab=topups' : `/me/wallet/topups/${id}`;
      case 'wallet_withdrawal':
        return isAdmin ? '/admin/wallet' : '/me/wallet/history?tab=withdrawals';
      default:
        break;
    }
  }
  // Love Reward: milestone gifts are claimed on Love Day; invitations and couple news on "Hồ sơ couple";
  // for the admin, the gifts to send.
  if (notification.type === 'milestone_reward') {
    return isAdmin ? '/admin/milestones?tab=couples' : '/loveday';
  }
  if (notification.type === 'system') {
    return isAdmin ? '/admin/milestones?tab=couples' : '/me/couple';
  }
  if (notification.type === 'wallet' && !isAdmin) return '/me/wallet';
  return null;
}
