import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Clock3, Copy, Gift, Heart, Sparkles, Ticket } from 'lucide-react';
import { minigameApi } from '../services/minigameApi';
import { formatCurrency } from '../utils/formatCurrency';
import { formatDateTime } from '../utils/formatDate';
import Loading from '../components/shared/Loading';
import ErrorState from '../components/shared/ErrorState';
import './MiniGame.css';

export default function MiniGame() {
  const [state, setState] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState(null);
  const [copied, setCopied] = useState(false);
  const inFlight = useRef(false);
  const resultHeading = useRef(null);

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

  const flip = async (cardIndex) => {
    if (inFlight.current || state?.playedToday) return;
    inFlight.current = true;
    setBusy(true);
    setSelected(cardIndex);
    setError(null);
    setCopied(false);
    try {
      const result = await minigameApi.play(cardIndex);
      setState((current) => ({ ...current, playedToday: true, todayResult: result,
        recentResults: [result, ...current.recentResults.filter((item) => item.playId !== result.playId)].slice(0, 7) }));
      requestAnimationFrame(() => resultHeading.current?.focus());
    } catch (err) {
      // A response can be lost after the server committed. Recover the award before allowing a retry.
      try { setState(await minigameApi.getState()); }
      catch { /* Keep the board; a retry is safe because the server returns the existing daily award. */ }
      setError(`${err.message} Bạn có thể tải lại kết quả hoặc thử lại; quà đã nhận sẽ được giữ nguyên.`);
    } finally {
      setBusy(false);
      setSelected(null);
      inFlight.current = false;
    }
  };

  const copy = async () => {
    try { await navigator.clipboard.writeText(state.todayResult.code); setCopied(true); }
    catch { setError('Không thể sao chép tự động. Bạn có thể chọn và sao chép mã hiển thị bên dưới.'); }
  };

  if (!state) return <div className="max-w-6xl mx-auto px-4 py-12">{error
    ? <ErrorState title="Chưa tải được mini game" message={error} onRetry={load} />
    : <Loading text="Đang chuẩn bị những món quà..." />}</div>;

  const reward = state.todayResult;
  return (
    <div className="flip-page max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      <div className="flex items-center justify-between gap-3 mb-6 text-sm">
        <span className="inline-flex items-center gap-2 font-semibold text-primary-600"><Sparkles size={17} /> LOVE TEE PLAY</span>
        <Link to="/me/vouchers" className="inline-flex items-center gap-2 font-semibold text-warm-700 hover:text-primary-600">Kho voucher <ArrowRight size={16} /></Link>
      </div>

      <div className="grid lg:grid-cols-[0.85fr_1.15fr] gap-8 lg:gap-12 items-center">
        <section>
          <p className="text-xs font-bold tracking-[0.2em] text-warm-500 uppercase mb-4">Một chút may mắn, một món quà</p>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.12] text-warm-900">Lật một thẻ.<br /><span className="text-primary-600">Nhận yêu thương.</span></h1>
          <p className="mt-5 text-warm-600 leading-relaxed max-w-md">Chọn một trong 6 thẻ và khám phá voucher của bạn. Thẻ nào cũng có quà, giảm đến <strong className="text-warm-900">50.000đ</strong> cho lần mua sắm tiếp theo.</p>
          <div className="flex flex-wrap gap-2 mt-6 text-xs font-semibold">
            <span className="rounded-full bg-white px-3 py-2 inline-flex items-center gap-2"><Gift size={15} /> 1 lượt miễn phí mỗi ngày</span>
            <span className="rounded-full bg-white px-3 py-2 inline-flex items-center gap-2"><Ticket size={15} /> Đơn từ {formatCurrency(state.minOrder)}</span>
          </div>
          <div className="mt-8 grid grid-cols-3 gap-2">
            {state.prizes.map((prize) => <div key={prize.amount} className="rounded-2xl bg-white p-3 sm:p-4">
              <p className="text-xs text-warm-500">Voucher giảm</p>
              <p className="text-xl sm:text-2xl font-extrabold text-warm-900 mt-1">{prize.amount / 1000}<span className="text-sm">K</span></p>
              <p className="text-xs text-warm-500 mt-1">Tỷ lệ {prize.chancePercent}%</p>
            </div>)}
          </div>
        </section>

        <section className="flip-board rounded-3xl bg-white p-4 sm:p-6 shadow-sm" aria-label="Bàn lật thẻ" aria-busy={busy}>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
            <h2 className="font-bold text-warm-900">{state.playedToday ? 'Món quà hôm nay của bạn' : 'Thẻ nào sẽ dành cho bạn?'}</h2>
            <span className="text-xs font-semibold rounded-full bg-warm-100 px-3 py-1.5">{state.playedToday ? 'Đã dùng lượt hôm nay' : 'Còn 1 lượt hôm nay'}</span>
          </div>
          <div className="grid grid-cols-3 gap-3 sm:gap-4">
            {Array.from({ length: 6 }, (_, index) => {
              const revealed = reward?.cardIndex === index;
              return <button key={index} type="button" className={`flip-card ${revealed ? 'is-revealed' : ''}`}
                disabled={busy || state.playedToday} onClick={() => flip(index)}
                aria-label={revealed ? `Thẻ ${index + 1}: voucher giảm ${formatCurrency(reward.amount)}` : `Lật thẻ số ${index + 1}`}
                aria-pressed={revealed}>
                <span className="flip-card-inner">
                  <span className="flip-card-front" aria-hidden="true">
                    <span className="flip-card-number">0{index + 1}</span>
                    <Heart className={`flip-card-heart ${busy && selected === index ? 'animate-pulse motion-reduce:animate-none' : ''}`} strokeWidth={1.25} />
                    <span className="text-[10px] sm:text-xs font-bold tracking-[0.15em]">{busy && selected === index ? 'ĐANG MỞ...' : 'LOVE TEE'}</span>
                  </span>
                  <span className="flip-card-back" aria-hidden="true">
                    <Ticket size={24} /><span className="text-[10px] sm:text-xs mt-2">BẠN NHẬN ĐƯỢC</span>
                    <strong className="text-3xl sm:text-4xl mt-1">{revealed ? `${reward.amount / 1000}K` : '?'}</strong>
                    <span className="text-[10px] sm:text-xs mt-1">Đơn từ 200K</span>
                  </span>
                </span>
              </button>;
            })}
          </div>
          <p className="mt-5 text-center text-xs text-warm-500 flex items-center justify-center gap-2"><Clock3 size={14} /> Lượt mới lúc 00:00 mỗi ngày (giờ Việt Nam)</p>
        </section>
      </div>

      {error && <div role="alert" className="mt-6 rounded-2xl bg-white p-4 text-sm text-primary-700">{error} <button type="button" onClick={load} disabled={busy} className="underline font-semibold ml-2">Tải lại kết quả</button></div>}

      {reward && <section className="mt-8 rounded-3xl bg-warm-900 text-white p-5 sm:p-7" aria-live="polite">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div>
            <h2 ref={resultHeading} tabIndex={-1} className="text-xl sm:text-2xl font-extrabold focus:outline-none">Bạn nhận được voucher {formatCurrency(reward.amount)}!</h2>
            <p className="text-sm text-warm-300 mt-2">Đã lưu vào kho voucher · Đơn từ {formatCurrency(reward.minOrder)} · HSD {formatDateTime(reward.expiresAt)}</p>
            <button type="button" onClick={copy} className="flex items-center gap-2 mt-3 min-h-10 text-xs sm:text-sm font-mono break-all text-left" aria-label="Sao chép mã voucher">
              <span>{reward.code}</span>{copied ? <Check size={16} className="shrink-0" /> : <Copy size={16} className="shrink-0" />}
            </button>
            {copied && <span role="status" className="text-xs text-warm-300">Đã sao chép mã</span>}
          </div>
          <Link to="/products" className="shrink-0 rounded-xl bg-primary-600 hover:bg-primary-700 px-5 py-3 font-bold text-sm inline-flex justify-center items-center gap-2">Mua sắm ngay <ArrowRight size={17} /></Link>
        </div>
      </section>}

      <div className="grid md:grid-cols-2 gap-6 mt-8">
        <section className="rounded-2xl bg-white p-5 sm:p-6">
          <h2 className="font-bold text-warm-900 mb-4">Chơi vui, nhận quà thật</h2>
          <ol className="space-y-3 text-sm text-warm-600 list-decimal pl-5">
            <li>Mỗi tài khoản khách hàng có 1 lượt miễn phí mỗi ngày. Chọn thẻ bất kỳ; mọi thẻ có cùng tỷ lệ nhận quà.</li>
            <li>Voucher giảm 10.000đ, 20.000đ hoặc 50.000đ, áp dụng cho tiền sản phẩm từ 200.000đ, chưa gồm phí vận chuyển.</li>
            <li>Voucher có hạn {state.validDays} ngày từ lúc nhận, dùng 1 lần và chỉ dành cho tài khoản nhận quà. Chọn trong kho voucher khi thanh toán.</li>
            <li>Mỗi đơn dùng 1 voucher giảm tiền sản phẩm, theo quy tắc thanh toán của cửa hàng.</li>
          </ol>
        </section>
        <section className="rounded-2xl bg-white p-5 sm:p-6">
          <h2 className="font-bold text-warm-900 mb-4">7 lượt chơi gần nhất</h2>
          {state.recentResults.length ? <ul className="divide-y divide-warm-100">
            {state.recentResults.map((item) => <li key={item.playId} className="py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3"><span className="rounded-xl bg-warm-100 p-2.5 text-primary-600"><Gift size={18} /></span><div>
                <p className="text-sm font-bold text-warm-900">Giảm {formatCurrency(item.amount)}</p>
                <p className="text-xs text-warm-500 mt-1">{formatDateTime(item.playedAt)}</p>
              </div></div>
              <Link to="/me/vouchers" className="text-xs font-semibold text-primary-600 hover:underline">Xem voucher</Link>
            </li>)}
          </ul> : <div className="py-6 text-center text-warm-500"><Gift className="mx-auto mb-3" size={28} /><p className="text-sm">Món quà đầu tiên đang chờ bạn lật thẻ.</p></div>}
        </section>
      </div>
    </div>
  );
}
