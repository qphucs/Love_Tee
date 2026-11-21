import { useState } from 'react';
import { Copy, Heart, RefreshCw, Share2 } from 'lucide-react';
import { Button } from '../ui';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import { myProfileApi } from '../../services/myAccountApi';
import { copyText, shareText } from '../../utils/shareText';
import SensitiveChangeModal from './SensitiveChangeModal';

/**
 * ID LoveTee of the signed-in customer: the partner types it to send a couple invitation. Copy, share (share sheet on
 * phones, copy elsewhere) and change (password + confirmation, at most 3 times a day). Used by "Hồ sơ" and "Hồ sơ couple".
 */
const LoveIdCard = ({ loveId, changesLeftToday = 0, onChanged, compact = false }) => {
  const confirm = useConfirm();
  const toast = useToast();
  const [asking, setAsking] = useState(false);

  if (!loveId) {
    return (
      <p className="text-sm text-warm-600 bg-warm-50 rounded-xl p-3">
        ID LoveTee chỉ có ở tài khoản mua hàng online.
      </p>
    );
  }

  const share = () => shareText({
    title: 'ID LoveTee của mình',
    text: `Ghép đôi với mình trên LoveTee nhé! ID LoveTee của mình: ${loveId}`,
    copyValue: loveId,
    copiedMessage: `Đã sao chép ${loveId}`,
  });

  const startChange = async () => {
    const ok = await confirm({
      title: 'Đổi ID LoveTee?',
      message: 'ID hiện tại sẽ không dùng để mời bạn được nữa ngay sau khi đổi. Lời mời đã gửi cho bạn trước đó vẫn giữ nguyên.',
      details: [`Hôm nay bạn còn ${changesLeftToday} lần đổi.`],
      confirmText: 'Tiếp tục',
      tone: 'warning',
    });
    if (ok) setAsking(true);
  };

  const change = async ({ password }) => {
    const result = await myProfileApi.regenerateLoveId(password);
    setAsking(false);
    toast.success(`ID LoveTee mới của bạn: ${result.loveId}`);
    onChanged?.(result.loveId, result.changesLeftToday);
  };

  return (
    <div className={`rounded-2xl border border-primary-100 bg-gradient-to-br from-primary-50 via-white to-pinky-50 ${compact ? 'p-4' : 'p-5'}`}>
      <div className="flex items-center gap-2 text-sm font-semibold text-primary-700">
        <Heart className="w-4 h-4 fill-primary-200" aria-hidden="true" /> ID LoveTee của bạn
      </div>
      <p className={`mt-2 font-mono font-bold tracking-[0.12em] text-warm-900 ${compact ? 'text-2xl' : 'text-3xl'}`} aria-label={`ID LoveTee ${loveId.split('').join(' ')}`}>
        {loveId}
      </p>
      <p className="mt-1 text-xs text-warm-600">Gửi ID này cho người ấy để họ mời bạn ghép đôi. Không ai tìm được bạn bằng số điện thoại.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button size="sm" icon={Copy} onClick={() => copyText(loveId, `Đã sao chép ${loveId}`)}>Sao chép</Button>
        <Button size="sm" variant="outline" icon={Share2} onClick={share}>Chia sẻ</Button>
        <Button size="sm" variant="ghost" icon={RefreshCw} onClick={startChange} disabled={changesLeftToday <= 0}
          title={changesLeftToday <= 0 ? 'Hôm nay bạn đã đổi đủ 3 lần' : undefined}>
          Đổi ID{changesLeftToday <= 0 ? ' (hết lượt hôm nay)' : ''}
        </Button>
      </div>
      <SensitiveChangeModal open={asking} title="Xác nhận đổi ID LoveTee" submitText="Đổi ID"
        description="Nhập mật khẩu để tạo ID LoveTee mới." onClose={() => setAsking(false)} onSubmit={change} />
    </div>
  );
};

export default LoveIdCard;
