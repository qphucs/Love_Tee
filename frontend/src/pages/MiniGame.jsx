import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Clock3, Copy, Gift, Sparkles, Ticket, X } from 'lucide-react';
import { minigameApi } from '../services/minigameApi';
import { formatCurrency } from '../utils/formatCurrency';
import { formatDateTime } from '../utils/formatDate';
import Loading from '../components/shared/Loading';
import ErrorState from '../components/shared/ErrorState';
import './MiniGame.css';

const SLOTS = 6;
const BEAR_COLORS = ['#F4D9B8', '#C98B6B', '#F2B8C6', '#8B5E3C', '#FFF7EC', '#E7A86B'];
// x of the claw in % of the glass: the chute takes the left 16%, the bears share the rest.
const slotX = (index) => 18 + (index + 0.5) * (80 / SLOTS);
const CHUTE_X = 8.5;

const reducedMotion = () => typeof window !== 'undefined'
  && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function Bear({ color, className = '' }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <circle cx="16" cy="14" r="8" fill={color} stroke="#5b3a29" strokeWidth="2" />
      <circle cx="48" cy="14" r="8" fill={color} stroke="#5b3a29" strokeWidth="2" />
      <ellipse cx="32" cy="50" rx="18" ry="13" fill={color} stroke="#5b3a29" strokeWidth="2" />
      <circle cx="32" cy="27" r="17" fill={color} stroke="#5b3a29" strokeWidth="2" />
      <ellipse cx="32" cy="32" rx="7" ry="5.5" fill="#fff4e6" />
      <circle cx="25" cy="24" r="2.2" fill="#2b1a12" />
      <circle cx="39" cy="24" r="2.2" fill="#2b1a12" />
      <circle cx="32" cy="30.5" r="2" fill="#2b1a12" />
      <path d="M28 51 l4 3 4-3" fill="none" stroke="#790B13" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

function prizeTitle(result) {
  if (!result) return '';
  if (result.prizeType === 'miss') return 'Gắp trượt mất rồi';
  if (result.prizeType === 'gift') return `Bạn gắp được quà: ${result.giftName}`;
  return `Bạn gắp được voucher giảm ${formatCurrency(result.amount)}`;
}

export default function MiniGame() {
  const [state, setState] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [pos, setPos] = useState(2);
  // idle | drop | close | lift | carry | release | slip
  const [phase, setPhase] = useState('idle');
  const [clawX, setClawX] = useState(slotX(2));
  const [latest, setLatest] = useState(null);
  const [copied, setCopied] = useState(null);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  const resultHeading = useRef(null);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const load = useCallback(async () => {
    setError(null);
    try { setState(await minigameApi.getState()); }
    catch (err) { setError(err.message); }
  }, []);

  useEffect(() => { load(); }, [load]);
  // Refresh after returning from another tab and when a new Vietnam day starts.
  useEffect(() => {
    const refresh = () => { if (!document.hidden && !inFlight.current) load(); };
    document.addEventListener('visibilitychange', refresh);
    const remaining = state?.nextPlayAt ? new Date(state.nextPlayAt).getTime() - Date.now() : 0;
    const timer = remaining > 0 ? setTimeout(refresh, Math.min(remaining + 500, 86400500)) : null;
    return () => { document.removeEventListener('visibilitychange', refresh); clearTimeout(timer); };
  }, [load, state?.nextPlayAt]);

  const canPlay = !!state && state.playsLeft > 0 && !busy;

  const move = (step) => {
    if (!canPlay) return;
    setPos((current) => {
      const next = Math.min(SLOTS - 1, Math.max(0, current + step));
      setClawX(slotX(next));
      return next;
    });
  };

  const grab = async () => {
    if (inFlight.current || !canPlay) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    setCopied(null);
    setLatest(null);
    const fast = reducedMotion();
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, fast ? 0 : ms));
    const step = (name) => { if (mounted.current) setPhase(name); };
    try {
      const request = minigameApi.play(pos);
      step('drop');
      await wait(800);
      let result;
      try { result = await request; }
      catch (err) {
        step('lift');
        await wait(700);
        // A response can be lost after the server committed: read the plays again before allowing a retry.
        try { if (mounted.current) setState(await minigameApi.getState()); } catch { /* keep the board */ }
        if (mounted.current) setError(`${err.message} Nếu lượt đã được tính, kết quả nằm trong lịch sử bên dưới.`);
        return;
      }
      step('close');
      await wait(300);
      if (result.prizeType === 'miss') {
        step('slip');
        await wait(1100);
      } else {
        step('lift');
        await wait(900);
        step('carry');
        if (mounted.current) setClawX(CHUTE_X);
        await wait(750);
        step('release');
        await wait(600);
      }
      if (!mounted.current) return;
      setLatest(result);
      setState((current) => ({
        ...current,
        playsLeft: Math.max(0, current.playsLeft - 1),
        todayResults: [...current.todayResults.filter((item) => item.playId !== result.playId), result],
        recentResults: [result, ...current.recentResults.filter((item) => item.playId !== result.playId)].slice(0, 9),
      }));
      requestAnimationFrame(() => { resultHeading.current?.focus({ preventScroll: true }); resultHeading.current?.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' }); });
    } finally {
      if (mounted.current) {
        setPhase('idle');
        setClawX(slotX(pos));
        setBusy(false);
      }
      inFlight.current = false;
    }
  };

  const onKeyDown = (event) => {
    if (event.key === 'ArrowLeft') { event.preventDefault(); move(-1); }
    else if (event.key === 'ArrowRight') { event.preventDefault(); move(1); }
    else if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); grab(); }
  };

  const copy = async (code) => {
    try { await navigator.clipboard.writeText(code); setCopied(code); }
    catch { setError('Không thể sao chép tự động. Bạn có thể chọn và sao chép mã hiển thị.'); }
  };

  if (!state) return <div className="max-w-6xl mx-auto px-4 py-12">{error
    ? <ErrorState title="Chưa tải được mini game" message={error} onRetry={load} />
    : <Loading text="Đang chuẩn bị máy gắp gấu..." />}</div>;

  const carrying = ['close', 'lift', 'carry', 'slip'].includes(phase);
  const used = state.dailyPlays - state.playsLeft;

  return (
    <div className="claw-page max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      <div className="flex items-center justify-between gap-3 mb-6 text-sm">
        <span className="inline-flex items-center gap-2 font-semibold text-primary-600"><Sparkles size={17} /> LOVE TEE PLAY</span>
        <Link to="/me/vouchers" className="inline-flex items-center gap-2 font-semibold text-warm-700 hover:text-primary-600">Kho voucher <ArrowRight size={16} /></Link>
      </div>

      <div className="grid lg:grid-cols-[0.8fr_1.2fr] gap-8 lg:gap-12 items-start">
        <section>
          <p className="text-xs font-bold tracking-[0.2em] text-warm-500 uppercase mb-4">Máy gắp gấu LoveTee</p>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.12] text-warm-900">Gắp một chú gấu.<br /><span className="text-primary-600">Mang quà về nhà.</span></h1>
          <p className="mt-5 text-warm-600 leading-relaxed max-w-md">Đưa càng gắp tới chú gấu bạn thích rồi bấm <strong className="text-warm-900">Gắp</strong>. Gắp trúng sẽ nhận ngẫu nhiên một <strong className="text-warm-900">quà tặng</strong> hoặc <strong className="text-warm-900">voucher giảm đến 50.000đ</strong>, tự lưu vào kho voucher.</p>
          <div className="flex flex-wrap gap-2 mt-6 text-xs font-semibold">
            <span className="rounded-full bg-white px-3 py-2 inline-flex items-center gap-2"><Gift size={15} /> {state.dailyPlays} lượt miễn phí mỗi ngày</span>
            <span className="rounded-full bg-white px-3 py-2 inline-flex items-center gap-2"><Ticket size={15} /> Hạn dùng {state.validDays} ngày</span>
          </div>
          <div className="mt-8 rounded-2xl bg-white p-4 sm:p-5">
            <h2 className="text-sm font-bold text-warm-900 mb-3">Tỷ lệ mỗi lượt gắp</h2>
            <ul className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {state.prizes.map((prize) => <li key={prize.label} className={`rounded-xl px-3 py-2.5 ${prize.type === 'MISS' ? 'bg-warm-100 text-warm-600' : prize.type === 'GIFT' ? 'bg-primary-50 text-primary-700' : 'bg-cream text-warm-900'}`}>
                <p className="text-xs font-semibold">{prize.label}</p>
                <p className="text-lg font-extrabold mt-0.5">{prize.chancePercent}%</p>
              </li>)}
            </ul>
          </div>
        </section>

        <section className="order-first lg:order-none rounded-3xl bg-white p-3 sm:p-6 shadow-sm" aria-label="Máy gắp gấu" aria-busy={busy}>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="font-bold text-warm-900">{state.playsLeft > 0 ? 'Chọn chú gấu của bạn' : 'Hết lượt hôm nay'}</h2>
            <span className="text-xs font-semibold rounded-full bg-warm-100 px-3 py-1.5" aria-live="polite">Còn {state.playsLeft}/{state.dailyPlays} lượt hôm nay</span>
          </div>

          <div className="claw-machine" tabIndex={0} onKeyDown={onKeyDown}
            aria-label={`Càng gắp ở vị trí ${pos + 1} trên ${SLOTS}. Dùng phím mũi tên trái phải để di chuyển, phím cách để gắp.`}>
            <div className="claw-glass">
              <div className="claw-rail" />
              <div className={`claw phase-${phase}`} style={{ left: `${clawX}%` }}>
                <div className="claw-cable" />
                <div className="claw-head">
                  <span className="claw-arm claw-arm-left" />
                  <span className="claw-arm claw-arm-right" />
                  {carrying || phase === 'release'
                    ? <Bear color={BEAR_COLORS[pos]} className={`claw-bear ${phase === 'slip' ? 'is-slipping' : ''} ${phase === 'release' ? 'is-falling' : ''}`} />
                    : null}
                </div>
              </div>
              <div className="claw-chute"><span>QUÀ</span></div>
              <div className="claw-bears">
                {BEAR_COLORS.map((color, index) => (
                  <button key={color} type="button" tabIndex={-1} disabled={!canPlay}
                    onClick={() => { setPos(index); setClawX(slotX(index)); }}
                    className={`claw-slot ${index === pos ? 'is-target' : ''}`}
                    aria-label={`Đưa càng tới gấu số ${index + 1}`}>
                    <Bear color={color} className={`claw-floor-bear ${index === pos && (carrying || phase === 'release') && phase !== 'slip' ? 'is-taken' : ''}`} />
                  </button>
                ))}
              </div>
            </div>
            <div className="claw-panel">
              <button type="button" onClick={() => move(-1)} disabled={!canPlay || pos === 0} className="claw-btn" aria-label="Sang trái"><ArrowLeft size={20} /></button>
              <button type="button" onClick={grab} disabled={!canPlay} className="claw-grab">{busy ? 'Đang gắp...' : state.playsLeft > 0 ? 'Gắp' : 'Hết lượt'}</button>
              <button type="button" onClick={() => move(1)} disabled={!canPlay || pos === SLOTS - 1} className="claw-btn" aria-label="Sang phải"><ArrowRight size={20} /></button>
            </div>
          </div>
          <p className="mt-4 text-center text-xs text-warm-500 flex items-center justify-center gap-2"><Clock3 size={14} /> {used > 0 ? `Đã gắp ${used} lượt · ` : ''}Lượt mới lúc 00:00 mỗi ngày (giờ Việt Nam)</p>
        </section>
      </div>

      {error && <div role="alert" className="mt-6 rounded-2xl bg-white p-4 text-sm text-primary-700">{error} <button type="button" onClick={load} disabled={busy} className="underline font-semibold ml-2">Tải lại</button></div>}

      {latest && <section className={`mt-8 rounded-3xl p-5 sm:p-7 ${latest.prizeType === 'miss' ? 'bg-white text-warm-900' : 'bg-primary-700 text-cream'}`} aria-live="polite">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4 min-w-0">
            {latest.prizeType === 'gift' && (latest.giftImageUrl
              ? <img src={latest.giftImageUrl} alt="" className="w-16 h-16 rounded-2xl object-cover bg-cream shrink-0" />
              : <span className="w-16 h-16 rounded-2xl bg-cream text-primary-700 grid place-items-center shrink-0"><Gift size={28} /></span>)}
            <div className="min-w-0">
              <h2 ref={resultHeading} tabIndex={-1} className="text-xl sm:text-2xl font-extrabold focus:outline-none">{prizeTitle(latest)}</h2>
              {latest.prizeType === 'miss'
                ? <p className="text-sm text-warm-500 mt-2">{state.playsLeft > 0 ? `Đừng buồn, bạn còn ${state.playsLeft} lượt hôm nay.` : 'Tiếc quá, mai thử lại nhé.'}</p>
                : <>
                  <p className="text-sm opacity-80 mt-2">
                    {latest.prizeType === 'gift'
                      ? 'Đã lưu vào Kho voucher. Áp mã khi mua online hoặc đọc mã tại quầy, quà 0đ sẽ đi kèm đơn tiếp theo.'
                      : `Đã lưu vào Kho voucher · Đơn từ ${formatCurrency(latest.minOrder)}`} · HSD {formatDateTime(latest.expiresAt)}
                  </p>
                  <button type="button" onClick={() => copy(latest.code)} className="flex items-center gap-2 mt-3 min-h-10 text-xs sm:text-sm font-mono break-all text-left" aria-label="Sao chép mã voucher">
                    <span>{latest.code}</span>{copied === latest.code ? <Check size={16} className="shrink-0" /> : <Copy size={16} className="shrink-0" />}
                  </button>
                </>}
            </div>
          </div>
          {latest.prizeType !== 'miss' && <Link to="/products" className="shrink-0 rounded-xl bg-cream text-primary-700 hover:bg-white px-5 py-3 font-bold text-sm inline-flex justify-center items-center gap-2">Mua sắm ngay <ArrowRight size={17} /></Link>}
        </div>
      </section>}

      <div className="grid md:grid-cols-2 gap-6 mt-8">
        <section className="rounded-2xl bg-white p-5 sm:p-6">
          <h2 className="font-bold text-warm-900 mb-4">Luật chơi</h2>
          <ol className="space-y-3 text-sm text-warm-600 list-decimal pl-5">
            <li>Mỗi tài khoản có {state.dailyPlays} lượt gắp miễn phí mỗi ngày, làm mới lúc 00:00 giờ Việt Nam. Chú gấu nào cũng có cùng tỷ lệ.</li>
            <li>Mỗi lượt có thể gắp trượt. Gắp trúng nhận voucher giảm 10.000đ, 20.000đ, 50.000đ (đơn từ {formatCurrency(state.minOrder)}) hoặc một món quà tặng.</li>
            <li>Quà tặng được lưu thành voucher quà: áp mã khi đặt hàng, món quà 0đ được gửi kèm đơn. Nếu quà hết hàng trước khi dùng, voucher sẽ tạm không áp được.</li>
            <li>Voucher hạn {state.validDays} ngày, dùng 1 lần, chỉ dành cho tài khoản nhận. Mỗi đơn dùng tối đa 1 voucher mỗi nhóm.</li>
          </ol>
        </section>
        <section className="rounded-2xl bg-white p-5 sm:p-6">
          <h2 className="font-bold text-warm-900 mb-4">Lượt gắp gần đây</h2>
          {state.recentResults.length ? <ul className="divide-y divide-warm-100">
            {state.recentResults.map((item) => <li key={item.playId} className="py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className={`rounded-xl p-2.5 shrink-0 ${item.prizeType === 'miss' ? 'bg-warm-100 text-warm-400' : 'bg-primary-50 text-primary-600'}`}>
                  {item.prizeType === 'miss' ? <X size={18} /> : item.prizeType === 'gift' ? <Gift size={18} /> : <Ticket size={18} />}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-warm-900 truncate">{item.prizeType === 'miss' ? 'Gắp trượt' : item.prizeType === 'gift' ? `Quà: ${item.giftName}` : `Giảm ${formatCurrency(item.amount)}`}</p>
                  <p className="text-xs text-warm-500 mt-1">{formatDateTime(item.playedAt)}</p>
                </div>
              </div>
              {item.prizeType !== 'miss' && <Link to="/me/vouchers" className="text-xs font-semibold text-primary-600 hover:underline shrink-0">Xem voucher</Link>}
            </li>)}
          </ul> : <div className="py-6 text-center text-warm-500"><Gift className="mx-auto mb-3" size={28} /><p className="text-sm">Chú gấu đầu tiên đang chờ bạn.</p></div>}
        </section>
      </div>
    </div>
  );
}
