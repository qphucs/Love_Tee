import { useEffect, useMemo, useState } from 'react';
import { Info, Loader2, Lock, Percent, Plus, Power, RotateCcw, Search, Trash2 } from 'lucide-react';
import Modal from '../../components/ui/Modal';
import NumberInput from '../../components/ui/NumberInput';
import { MobileCard } from '../../components/ui';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import Pagination from '../../components/shared/Pagination';
import SearchBox from '../../components/shared/SearchBox';
import Highlight from '../../components/shared/Highlight';
import RowActions from '../../components/shared/RowActions';
import NoResults from '../../components/shared/NoResults';
import useListQuery from '../../hooks/useListQuery';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import useUnsavedChanges, { isDirty } from '../../hooks/useUnsavedChanges';
import { adminProductApi, adminPromotionApi } from '../../services/adminApi';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDateTime } from '../../utils/formatDate';

const FILTER_DEFAULTS = { state: '' };

const STATE_STYLE = {
  running: 'bg-green-100 text-green-700',
  upcoming: 'bg-sky-100 text-sky-700',
  ended: 'bg-stone-200 text-stone-600',
  off: 'bg-gray-100 text-gray-500',
};

const StatePill = ({ promotion }) => (
  <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${STATE_STYLE[promotion.state] || STATE_STYLE.off}`}>
    {promotion.stateLabel}
  </span>
);

/** price x (100 - percent) / 100 rounded to 1.000 ₫ (same rule as the backend). */
const afterPercent = (price, percent) => Math.round((Number(price) * (100 - Number(percent || 0))) / 100 / 1000) * 1000;

const local = (date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const toInput = (value) => (value ? String(value).slice(0, 16) : '');
const when = (value) => formatDateTime(value, { seconds: false });

const emptyForm = () => {
  const start = new Date();
  start.setMinutes(0, 0, 0);
  start.setHours(start.getHours() + 1);
  return { name: '', discountPercent: 10, startsAt: local(start), endsAt: local(new Date(start.getTime() + 7 * 86400000)), products: [] };
};

/** Product search with checkboxes; each line shows original → discounted shared price. */
const ProductPicker = ({ selected, percent, disabled, onChange }) => {
  const [keyword, setKeyword] = useState('');
  const [found, setFound] = useState([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(() => {
      adminProductApi.getProducts({ keyword: keyword || undefined, status: 'active', size: 30, sort: 'name,asc' })
        .then((page) => { if (!cancelled) setFound(page?.items || []); })
        .catch(() => { if (!cancelled) setFound([]); })
        .finally(() => { if (!cancelled) setLoading(false); });
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [keyword]);
  const chosen = new Set(selected.map((item) => item.productId));
  const toggle = (product) => {
    if (chosen.has(product.productId)) onChange(selected.filter((item) => item.productId !== product.productId));
    else onChange([...selected, {
      productId: product.productId, productCode: product.productCode, productName: product.productName,
      originalPrice: product.priceBase, imageUrl: product.thumbnailUrl,
    }]);
  };
  const line = (product, checked) => (
    <label key={product.productId} className={`flex items-center gap-3 px-3 py-2 text-sm ${disabled ? '' : 'cursor-pointer hover:bg-warm-50'}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={() => toggle(product)} className="rounded text-primary-600" />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-warm-900">{product.productName}</span>
        <span className="font-mono text-xs text-warm-500">{product.productCode}</span>
      </span>
      <span className="shrink-0 text-right tabular-nums">
        <span className="block text-xs text-warm-400 line-through">{formatCurrency(product.originalPrice ?? product.priceBase)}</span>
        <span className="font-semibold text-primary-700">{formatCurrency(afterPercent(product.originalPrice ?? product.priceBase, percent))}</span>
      </span>
    </label>
  );
  const others = found.filter((product) => !chosen.has(product.productId));
  return (
    <div className="border border-warm-200">
      {selected.length > 0 && (
        <div className="max-h-48 overflow-y-auto divide-y divide-warm-100 bg-primary-50/40">
          {selected.map((product) => line(product, true))}
        </div>
      )}
      {!disabled && (
        <>
          <div className="flex items-center gap-2 border-y border-warm-200 px-3 py-2">
            <Search className="h-4 w-4 text-warm-400" aria-hidden="true" />
            <input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="Tìm sản phẩm theo tên, mã…"
              aria-label="Tìm sản phẩm" className="w-full bg-transparent text-sm outline-none" />
            {loading && <Loader2 className="h-4 w-4 animate-spin text-warm-400" />}
          </div>
          <div className="max-h-56 overflow-y-auto divide-y divide-warm-100">
            {others.length ? others.map((product) => line(product, false))
              : <p className="px-3 py-3 text-sm text-warm-500">{loading ? 'Đang tìm…' : 'Không còn sản phẩm phù hợp'}</p>}
          </div>
        </>
      )}
    </div>
  );
};

/** Create / edit a campaign. Ended = read only; running: percent and start locked. */
const PromotionModal = ({ open, promotion, onClose, onSaved }) => {
  const [form, setForm] = useState(emptyForm);
  const [initial, setInitial] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const readOnly = Boolean(promotion?.readOnly);
  const { guardClose, release } = useUnsavedChanges(open && !readOnly && isDirty(form, initial));
  const close = guardClose(onClose);

  useEffect(() => {
    if (!open) return undefined;
    setErrors({});
    setFormError('');
    if (!promotion) {
      const next = emptyForm();
      setForm(next);
      setInitial(next);
      return undefined;
    }
    let cancelled = false;
    setLoadingDetail(true);
    adminPromotionApi.get(promotion.promotionId).then((detail) => {
      if (cancelled) return;
      const next = {
        name: detail.name, discountPercent: detail.discountPercent, startsAt: toInput(detail.startsAt),
        endsAt: toInput(detail.endsAt), products: detail.products || [],
      };
      setForm(next);
      setInitial(next);
    }).catch((err) => { if (!cancelled) setFormError(err.message); })
      .finally(() => { if (!cancelled) setLoadingDetail(false); });
    return () => { cancelled = true; };
  }, [open, promotion]);

  const set = (field) => (value) => setForm((current) => ({ ...current, [field]: value }));
  const save = async () => {
    setSaving(true);
    setErrors({});
    setFormError('');
    const payload = {
      name: form.name.trim(), discountPercent: form.discountPercent, startsAt: `${form.startsAt}:00`, endsAt: `${form.endsAt}:00`,
      productIds: form.products.map((product) => product.productId),
    };
    try {
      const saved = promotion ? await adminPromotionApi.update(promotion.promotionId, payload) : await adminPromotionApi.create(payload);
      release();
      onSaved(promotion ? `Đã lưu chương trình ${saved.code}` : `Đã tạo chương trình ${saved.code}`);
    } catch (err) {
      const fieldErrors = Object.fromEntries((err.fieldErrors || []).map((item) => [item.field, item.message]));
      setErrors(fieldErrors);
      setFormError(Object.keys(fieldErrors).length ? '' : err.message);
    } finally {
      setSaving(false);
    }
  };

  const fieldClass = 'input-field py-2 disabled:bg-gray-50 disabled:text-gray-500';
  const error = (field) => errors[field] && <p className="mt-1 text-xs text-red-600">{errors[field]}</p>;
  const percentLocked = readOnly || Boolean(promotion?.percentLocked);
  const example = useMemo(() => afterPercent(300000, form.discountPercent), [form.discountPercent]);

  return (
    <Modal open={open} size="lg" onClose={close} closeDisabled={saving}
      title={readOnly ? `Chương trình ${promotion?.code}` : promotion ? `Sửa chương trình ${promotion.code}` : 'Tạo chương trình giảm giá'}
      footer={(
        <>
          <button type="button" onClick={close} disabled={saving} className="rounded-xl border border-gray-200 px-4 py-2 text-sm">{readOnly ? 'Đóng' : 'Hủy'}</button>
          {!readOnly && (
            <button type="button" onClick={save} disabled={saving || loadingDetail}
              className="inline-flex items-center gap-2 rounded-xl bg-primary-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
              {saving && <Loader2 className="h-4 w-4 animate-spin" />} {promotion ? 'Lưu thay đổi' : 'Tạo chương trình'}
            </button>
          )}
        </>
      )}>
      {loadingDetail ? <Loading text="Đang tải chương trình..." /> : (
        <div className="space-y-4">
          {readOnly && (
            <p className="flex items-start gap-2 rounded-xl bg-stone-100 px-3 py-2 text-sm text-stone-700">
              <Lock className="mt-0.5 h-4 w-4 shrink-0" /> Chương trình đã kết thúc, chỉ xem được.
            </p>
          )}
          {!readOnly && promotion?.percentLocked && (
            <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
              <Lock className="mt-0.5 h-4 w-4 shrink-0" /> Chương trình đang diễn ra: không đổi được % giảm và thời gian bắt đầu. Muốn đổi, hãy tắt và tạo chương trình mới.
            </p>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="promotionName" className="mb-1 block text-sm font-medium text-gray-700">Tên chương trình</label>
              <input id="promotionName" value={form.name} disabled={readOnly} maxLength={200} placeholder="VD: Sale Giáng sinh"
                onChange={(event) => set('name')(event.target.value)} className={fieldClass} />
              {error('name')}
            </div>
            <div>
              <label htmlFor="promotionPercent" className="mb-1 block text-sm font-medium text-gray-700">Giảm (%)</label>
              <NumberInput id="promotionPercent" value={form.discountPercent} onValueChange={set('discountPercent')} disabled={percentLocked}
                min={1} max={90} label="Phần trăm giảm" error={errors.discountPercent} className={fieldClass} />
              <p className="mt-1 text-xs text-gray-500">VD: áo 300.000 ₫ còn {formatCurrency(example)} (trước voucher)</p>
            </div>
            <div className="hidden sm:block" />
            <div>
              <label htmlFor="promotionStart" className="mb-1 block text-sm font-medium text-gray-700">Bắt đầu</label>
              <input id="promotionStart" type="datetime-local" value={form.startsAt} disabled={percentLocked}
                onChange={(event) => set('startsAt')(event.target.value)} className={fieldClass} />
              {error('startsAt')}
            </div>
            <div>
              <label htmlFor="promotionEnd" className="mb-1 block text-sm font-medium text-gray-700">Kết thúc</label>
              <input id="promotionEnd" type="datetime-local" value={form.endsAt} disabled={readOnly}
                onChange={(event) => set('endsAt')(event.target.value)} className={fieldClass} />
              {error('endsAt')}
            </div>
          </div>
          <div>
            <p className="mb-1 text-sm font-medium text-gray-700">Sản phẩm áp dụng ({form.products.length})</p>
            <ProductPicker selected={form.products} percent={form.discountPercent} disabled={readOnly} onChange={set('products')} />
            {error('productIds')}
            <p className="mt-1 flex items-start gap-1.5 text-xs text-gray-500">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Biến thể có giá riêng cũng giảm cùng %. Áo cặp lấy mức rẻ hơn giữa giá giảm áo cặp và giá cặp sau giảm. Voucher tính trên giá đã giảm.
            </p>
          </div>
          {formError && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p>}
        </div>
      )}
    </Modal>
  );
};

/**
 * /admin/promotions — "Chương trình giảm giá": one percentage off the chosen products during a window. The discounted
 * price is the price before vouchers. A product is in one enabled campaign at a time.
 */
const Promotions = () => {
  const promotionList = useListQuery({ defaults: FILTER_DEFAULTS, fetcher: (query, options) => adminPromotionApi.search(query, options) });
  const { params, setParams, setPage, setSize, result: list, loading, error, keyword, reload } = promotionList;
  const toast = useToast();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(null); // { promotion | null }

  const toggle = async (promotion) => {
    const ok = await confirm({
      title: promotion.isActive ? `Tắt chương trình ${promotion.code}?` : `Bật chương trình ${promotion.code}?`,
      message: promotion.isActive
        ? `"${promotion.name}": ${promotion.productCount} sản phẩm sẽ về giá gốc ngay.`
        : `"${promotion.name}" sẽ giảm ${promotion.discountPercent}% trong thời gian đã đặt.`,
      confirmText: promotion.isActive ? 'Tắt chương trình' : 'Bật chương trình',
      tone: promotion.isActive ? 'danger' : 'default',
      onConfirm: () => adminPromotionApi.setStatus(promotion.promotionId, !promotion.isActive),
    });
    if (ok) {
      toast.success(promotion.isActive ? 'Đã tắt chương trình' : 'Đã bật chương trình');
      reload();
    }
  };

  const remove = async (promotion) => {
    const ok = await confirm({
      title: `Xoá chương trình ${promotion.code}?`,
      message: `"${promotion.name}" chưa bắt đầu và sẽ bị xoá hẳn.`,
      confirmText: 'Xoá', tone: 'danger',
      onConfirm: () => adminPromotionApi.remove(promotion.promotionId),
    });
    if (ok) {
      toast.success('Đã xoá chương trình');
      reload();
    }
  };

  const items = list?.items || [];
  const hasFilters = Boolean(params.state);
  const actions = (promotion) => (
    <div className="flex justify-end gap-1" onClick={(event) => event.stopPropagation()} role="presentation">
      <RowActions onDetail={() => setEditing({ promotion })} onEdit={() => setEditing({ promotion })} label={promotion.code} />
      {!promotion.readOnly && (
        <button type="button" title={promotion.isActive ? 'Tắt' : 'Bật'} aria-label={`${promotion.isActive ? 'Tắt' : 'Bật'} ${promotion.code}`} onClick={() => toggle(promotion)}
          className={`inline-flex h-9 w-9 items-center justify-center rounded-lg hover:bg-warm-100 ${promotion.isActive ? 'text-red-600' : 'text-warm-500'}`}><Power className="h-4 w-4" /></button>
      )}
      {promotion.deletable && (
        <button type="button" title="Xoá" aria-label={`Xoá ${promotion.code}`} onClick={() => remove(promotion)}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-warm-500 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
      )}
    </div>
  );

  return (
    <div className="list-page space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Chương trình giảm giá</h2>
          <p className="mt-1 text-sm text-gray-500">Giảm % giá gốc cho các sản phẩm được chọn trong một khoảng thời gian. Đây là giá trước voucher; voucher vẫn áp thêm khi thanh toán.</p>
        </div>
        <button type="button" onClick={() => setEditing({ promotion: null })} className="btn-primary inline-flex shrink-0 items-center gap-2 self-start whitespace-nowrap px-4 py-2.5 text-sm">
          <Plus className="h-4 w-4" /> Tạo chương trình
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-gray-100 bg-white p-4 text-sm md:grid-cols-3">
        <SearchBox {...promotionList.search} className="md:col-span-2" placeholder="Tìm theo tên, mã KM…" ariaLabel="Tìm chương trình" />
        <div className="flex gap-2">
          <select value={params.state} onChange={(event) => setParams({ state: event.target.value })} aria-label="Trạng thái" className="flex-1 rounded-xl border border-gray-200 bg-white px-3 py-2">
            <option value="">Tất cả trạng thái</option>
            <option value="running">Đang diễn ra</option>
            <option value="upcoming">Sắp diễn ra</option>
            <option value="ended">Đã kết thúc</option>
            <option value="off">Đã tắt</option>
          </select>
          {hasFilters && (
            <button type="button" title="Xóa bộ lọc" aria-label="Xóa bộ lọc" onClick={() => setParams({ ...FILTER_DEFAULTS, keyword: '' })}
              className="rounded-xl border border-gray-200 px-2 text-gray-500 hover:text-primary-600"><RotateCcw className="h-4 w-4" /></button>
          )}
        </div>
      </div>

      <div className="list-card overflow-hidden rounded-2xl border border-gray-100 bg-white">
        {loading && !list ? <Loading text="Đang tải chương trình..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được chương trình" message={error.message} onRetry={reload} /></div>
        ) : items.length === 0 ? (
          <NoResults keyword={keyword} emptyText={`Chưa có chương trình nào${hasFilters ? ' khớp bộ lọc' : ''}`} icon={Percent} onClear={promotionList.search.onClear} />
        ) : (
          <div className={`list-fill ${loading ? 'opacity-60' : ''}`}>
            <ul className="space-y-2 bg-warm-50/60 p-3 md:hidden">
              {items.map((promotion) => (
                <li key={promotion.promotionId}>
                  <MobileCard onClick={() => setEditing({ promotion })}
                    code={<Highlight text={promotion.code} keyword={keyword} />} status={<StatePill promotion={promotion} />}
                    title={promotion.name} subtitle={`${when(promotion.startsAt)} → ${when(promotion.endsAt)} · ${promotion.productCount} sản phẩm`}
                    amount={`-${promotion.discountPercent}%`} />
                </li>
              ))}
            </ul>
            <div className="list-scroll hidden overflow-x-auto md:block">
              <table className="w-full min-w-[820px] text-sm">
                <thead className="bg-gray-50 text-left text-gray-500">
                  <tr>
                    <th className="px-4 py-3 font-medium w-14">STT</th>
                    <th className="px-4 py-3 font-medium">Chương trình</th>
                    <th className="px-4 py-3 font-medium">Giảm</th>
                    <th className="px-4 py-3 font-medium">Thời gian</th>
                    <th className="px-4 py-3 font-medium">Sản phẩm</th>
                    <th className="px-4 py-3 font-medium">Trạng thái</th>
                    <th className="px-4 py-3 font-medium text-right">Chức năng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {items.map((promotion, index) => (
                    <tr key={promotion.promotionId} onClick={() => setEditing({ promotion })} className="cursor-pointer hover:bg-gray-50">
                      <td className="px-4 py-3 text-gray-500 tabular-nums">{(list.page ?? 0) * (list.size ?? 10) + index + 1}</td>
                      <td className="px-4 py-3">
                        <p className="font-mono font-semibold"><Highlight text={promotion.code} keyword={keyword} /></p>
                        <p className="text-gray-600"><Highlight text={promotion.name} keyword={keyword} /></p>
                      </td>
                      <td className="px-4 py-3 text-lg font-bold tabular-nums text-primary-700">-{promotion.discountPercent}%</td>
                      <td className="px-4 py-3 text-xs tabular-nums text-gray-600">{when(promotion.startsAt)}<br />→ {when(promotion.endsAt)}</td>
                      <td className="px-4 py-3 tabular-nums">{promotion.productCount}</td>
                      <td className="px-4 py-3"><StatePill promotion={promotion} /></td>
                      <td className="px-4 py-3">{actions(promotion)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {list && !error && (
          <Pagination page={list.page} size={list.size} totalItems={list.totalItems} totalPages={list.totalPages} onPageChange={setPage} onSizeChange={setSize} />
        )}
      </div>

      <PromotionModal open={Boolean(editing)} promotion={editing?.promotion || null} onClose={() => setEditing(null)}
        onSaved={(text) => { setEditing(null); toast.success(text); reload(); }} />
    </div>
  );
};

export default Promotions;
