import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Heart, Loader2, Search, Send, UserRound } from 'lucide-react';
import { Button } from '../ui';
import { assetUrl } from '../../services/apiClient';
import coupleApi from '../../services/coupleApi';
import useConfirm from '../../hooks/useConfirm';

const LOVE_ID = /^LT-[2-9A-HJKMNP-Z]{6}$/;

/** "lt-abc 234" → "LT-ABC234" (same rule as the backend). */
const normalizeLoveId = (value) => {
  const text = value.trim().toUpperCase().replace(/[\s.]/g, '');
  if (!text) return '';
  if (text.startsWith('LT-')) return text;
  return text.startsWith('LT') ? `LT-${text.slice(2)}` : `LT-${text}`;
};

/**
 * Invite the partner by ID LoveTee: couple name + ID, "Kiểm tra" shows who the ID belongs to (masked name, avatar),
 * then "Gửi lời mời" asks for confirmation. onInvite(coupleName, loveId, anniversaryDate) sends it (true on success).
 * defaultName: couple name to start with (e.g. when inviting someone else for the same couple).
 */
const localToday = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

const InviteByIdForm = ({ onInvite, defaultName = '', defaultDate = localToday(), busy = false, submitText = 'Gửi lời mời', compact = false }) => {
  const reduceMotion = useReducedMotion();
  const confirm = useConfirm();
  const [coupleName, setCoupleName] = useState(defaultName);
  const [loveId, setLoveId] = useState('');
  const [anniversaryDate, setAnniversaryDate] = useState(defaultDate);
  const [preview, setPreview] = useState(null);
  const [checking, setChecking] = useState(false);
  const [errors, setErrors] = useState({});

  const changeId = (value) => {
    setLoveId(value.toUpperCase());
    setPreview(null);
    setErrors((current) => ({ ...current, loveId: undefined }));
  };

  const check = async () => {
    const id = normalizeLoveId(loveId);
    if (!LOVE_ID.test(id)) {
      setErrors((current) => ({ ...current, loveId: 'ID LoveTee có dạng LT- và 6 ký tự, ví dụ LT-7KQ2MX' }));
      return null;
    }
    setChecking(true);
    try {
      const found = await coupleApi.lookup(id);
      setLoveId(found.loveId);
      setPreview(found);
      return found;
    } catch (error) {
      setPreview(null);
      setErrors((current) => ({ ...current, loveId: error.message }));
      return null;
    } finally {
      setChecking(false);
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    const found = {};
    if (!coupleName.trim()) found.coupleName = 'Vui lòng nhập tên cặp đôi';
    else if (coupleName.trim().length > 50) found.coupleName = 'Tên cặp đôi tối đa 50 ký tự';
    if (!anniversaryDate) found.anniversaryDate = 'Vui lòng chọn ngày bắt đầu yêu';
    else if (anniversaryDate > localToday()) found.anniversaryDate = 'Ngày bắt đầu yêu không được ở tương lai';
    setErrors((current) => ({ ...current, ...found }));
    if (Object.keys(found).length) return;
    const person = preview || await check();
    if (!person) return;
    const ok = await confirm({
      title: `Mời ${person.maskedName} ghép đôi?`,
      message: `Cặp đôi “${coupleName.trim()}” · ID ${person.loveId} · bắt đầu yêu từ ${anniversaryDate}`,
      details: [
        'Lời mời có hiệu lực 7 ngày; bạn có thể huỷ khi người ấy chưa trả lời.',
        'Bộ đếm ngày yêu bắt đầu đúng lúc người ấy chấp nhận. Người ấy sẽ thấy ngày bắt đầu yêu trước khi chấp nhận; hai bạn có thể đổi ngày này trong hồ sơ cặp đôi.',
      ],
      confirmText: submitText,
    });
    if (!ok) return;
    const sent = await onInvite(coupleName.trim(), person.loveId, anniversaryDate);
    if (sent) {
      setLoveId('');
      setPreview(null);
    }
  };

  return (
    <form onSubmit={submit} noValidate className={`grid grid-cols-1 ${compact ? '' : 'sm:grid-cols-2'} gap-4`}>
      <div>
        <label htmlFor="inviteCoupleName" className="block text-sm font-semibold text-warm-800 mb-1.5">Tên cặp đôi</label>
        <input id="inviteCoupleName" value={coupleName} maxLength={50} placeholder="VD: Hải & Trà"
          onChange={(event) => { setCoupleName(event.target.value); setErrors((current) => ({ ...current, coupleName: undefined })); }}
          aria-invalid={Boolean(errors.coupleName)} className="input-field h-11" />
        {errors.coupleName ? <p className="text-xs text-red-600 mt-1">{errors.coupleName}</p>
          : <p className="text-xs text-warm-500 mt-1">Tối đa 50 ký tự, đổi được sau.</p>}
      </div>
      <div className={compact ? '' : 'sm:col-span-2'}>
        <label htmlFor="coupleAnniversaryDate" className="block text-sm font-semibold text-warm-800 mb-1.5">Ngày bắt đầu yêu</label>
        <input id="coupleAnniversaryDate" type="date" value={anniversaryDate} max={localToday()}
          onChange={(event) => { setAnniversaryDate(event.target.value); setErrors((current) => ({ ...current, anniversaryDate: undefined })); }}
          aria-invalid={Boolean(errors.anniversaryDate)} className="input-field h-11 max-w-xs" />
        {errors.anniversaryDate ? <p role="alert" className="text-xs text-red-600 mt-1">{errors.anniversaryDate}</p>
          : <p className="text-xs text-warm-500 mt-1">Ghi trên hồ sơ cặp đôi. Ngày yêu và các cột mốc tính từ lúc người ấy chấp nhận.</p>}
      </div>
      <div>
        <label htmlFor="inviteLoveId" className="block text-sm font-semibold text-warm-800 mb-1.5">ID LoveTee của người ấy</label>
        <div className="flex gap-2">
          <input id="inviteLoveId" value={loveId} maxLength={12} placeholder="LT-XXXXXX" autoComplete="off" spellCheck={false}
            onChange={(event) => changeId(event.target.value)} onBlur={() => loveId && setLoveId(normalizeLoveId(loveId))}
            aria-invalid={Boolean(errors.loveId)} aria-describedby="inviteLoveIdHint"
            className="input-field h-11 font-mono tracking-wider uppercase flex-1 min-w-0" />
          <Button type="button" variant="outline" icon={checking ? Loader2 : Search} onClick={check} disabled={checking || !loveId.trim()}
            className={checking ? '[&>svg]:animate-spin' : ''}>Kiểm tra</Button>
        </div>
        {errors.loveId ? <p role="alert" className="text-xs text-red-600 mt-1">{errors.loveId}</p>
          : <p id="inviteLoveIdHint" className="text-xs text-warm-500 mt-1">Người ấy xem ID ở Tài khoản của tôi &gt; Hồ sơ couple.</p>}
      </div>

      <AnimatePresence>
        {preview && (
          <motion.div key={preview.loveId} initial={reduceMotion ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0 }}
            className={`${compact ? '' : 'sm:col-span-2'} flex items-center gap-3 rounded-2xl border border-primary-200 bg-primary-50/60 p-3`}>
            {preview.avatarUrl ? (
              <img src={assetUrl(preview.avatarUrl)} alt="" className="w-11 h-11 rounded-full object-cover" />
            ) : (
              <span className="w-11 h-11 rounded-full bg-white text-primary-500 flex items-center justify-center"><UserRound className="w-5 h-5" /></span>
            )}
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-warm-900">{preview.maskedName}</p>
              <p className="text-xs font-mono text-warm-600">{preview.loveId}</p>
            </div>
            <Heart className="w-5 h-5 text-primary-500 fill-primary-200" aria-hidden="true" />
          </motion.div>
        )}
      </AnimatePresence>

      <div className={`${compact ? '' : 'sm:col-span-2'} flex flex-col sm:flex-row sm:items-center gap-3`}>
        <Button type="submit" size="lg" icon={busy ? Loader2 : Send} disabled={busy || checking}
          className={busy ? '[&>svg]:animate-spin' : ''}>{submitText}</Button>
        <p className="text-xs text-warm-500">Lời mời có hiệu lực 7 ngày. Mỗi giờ tra cứu / mời tối đa 20 lần.</p>
      </div>
    </form>
  );
};

export default InviteByIdForm;
