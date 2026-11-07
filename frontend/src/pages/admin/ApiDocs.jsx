import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BookOpen, ChevronDown, Search, X } from 'lucide-react';
import apiDocsApi from '../../services/apiDocsApi';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import { formatDateTime } from '../../utils/formatDate';
import Markdown from './apiDocs/Markdown';
import EndpointRow from './apiDocs/EndpointRow';
import { METHODS, ROLES, ROLE_LABELS, VERSIONS, buildModel, fold } from './apiDocs/openApiModel';

const BASE_KEY = 'lovetee-apidocs-base';
const listParam = (params, name) => (params.get(name) || '').split(',').filter(Boolean);

const readBase = () => {
  try {
    return localStorage.getItem(BASE_KEY) || '';
  } catch {
    return '';
  }
};

const Chip = ({ active, onClick, children }) => (
  <button type="button" onClick={onClick} aria-pressed={active}
    className={`px-2.5 py-1 rounded-full border text-xs inline-flex items-center gap-1 ${active
      ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'}`}>
    {children}
  </button>
);

/**
 * /admin/api-docs (admin only): the API documentation generated from the code. The spec is fetched from
 * GET /api/v1/admin/api-docs with the admin token when the page opens; the bundle holds no API data.
 */
const ApiDocs = () => {
  const [spec, setSpec] = useState(null);
  const [fetchedAt, setFetchedAt] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') || '');
  const [openIds, setOpenIds] = useState(() => new Set());
  const [conventionsOpen, setConventionsOpen] = useState(false);
  const [baseUrl, setBaseUrl] = useState(readBase);
  const searchRef = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setSpec(await apiDocsApi.getSpec());
      setFetchedAt(new Date());
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const model = useMemo(() => (spec ? buildModel(spec) : null), [spec]);
  const versions = listParam(params, 'ver');
  const methods = listParam(params, 'method');
  const roles = listParam(params, 'role');
  const q = params.get('q') || '';

  const updateParams = useCallback((changes) => setParams((current) => {
    const next = new URLSearchParams(current);
    Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
    return next;
  }, { replace: true }), [setParams]);

  // search typed into the box reaches the URL after a short pause
  useEffect(() => {
    const timer = setTimeout(() => { if (query.trim() !== q) updateParams({ q: query.trim() }); }, 200);
    return () => clearTimeout(timer);
  }, [query, q, updateParams]);

  // "/" focuses the search box
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toggleIn = (name, list, value) => updateParams({ [name]: (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]).join(',') });
  const clearAll = () => { setQuery(''); updateParams({ q: '', ver: '', method: '', role: '' }); };
  const changeBase = (value) => {
    setBaseUrl(value);
    try { localStorage.setItem(BASE_KEY, value); } catch { /* storage off */ }
  };

  const words = fold(q).split(/\s+/).filter(Boolean);
  const matches = useCallback((op) => (!versions.length || versions.includes(op.version))
    && (!methods.length || methods.includes(op.method))
    && (!roles.length || op.roles.some((role) => roles.includes(role)))
    && words.every((word) => op.search.includes(word)), [versions, methods, roles, words]);

  if (loading && !spec) return <Loading text="Đang tải tài liệu API..." />;
  if (error && !spec) {
    return (
      <ErrorState title={error.status === 403 ? 'Không có quyền xem tài liệu API' : 'Không tải được tài liệu API'}
        message={error.message} onRetry={error.status === 403 ? undefined : load} />
    );
  }
  if (!model) return null;

  const shown = model.ops.filter(matches);
  const count = (pred) => model.ops.filter(pred).length;
  const filtered = Boolean(q || versions.length || methods.length || roles.length);
  const base = baseUrl || model.server;
  const toggleOp = (id) => setOpenIds((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const jumpTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <div className="space-y-5 pb-16 min-w-0">
      <header className="flex flex-col gap-2">
        <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2"><BookOpen className="w-5 h-5 text-primary-600" /> {model.info.title || 'Tài liệu API'}</h2>
        <p className="text-sm text-gray-500 max-w-3xl">Tất cả endpoint của backend, sinh trực tiếp từ mã nguồn mỗi lần mở trang. Bấm một dòng để xem quyền, tham số, body, dữ liệu trả về và lệnh cURL mẫu.</p>
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-gray-500 tabular-nums">
          <span><b className="text-gray-900">{model.ops.length}</b> endpoint</span>
          <span>v1: <b className="text-gray-900">{count((op) => op.version === 'v1')}</b> · v2: <b className="text-gray-900">{count((op) => op.version === 'v2')}</b></span>
          <span><b className="text-gray-900">{model.groups.length}</b> nhóm</span>
          {fetchedAt && <span>Lấy lúc {formatDateTime(fetchedAt)}</span>}
        </div>
      </header>

      <div className="sticky top-0 z-10 -mx-4 sm:-mx-6 px-4 sm:px-6 py-3 bg-gray-50/95 backdrop-blur border-b border-gray-200 space-y-2">
        <div className="flex flex-col md:flex-row gap-2">
          <label className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input ref={searchRef} id="apiDocsSearch" value={query} onChange={(e) => setQuery(e.target.value)} type="search"
              placeholder="Tìm theo đường dẫn, tên, mô tả, tham số… (phím /)" aria-label="Tìm API"
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-gray-200 bg-white text-sm" />
          </label>
          <label className="flex items-center gap-2 text-xs text-gray-500 md:w-80 min-w-0">
            <span className="shrink-0">Base URL</span>
            <input id="apiDocsBase" value={base} onChange={(e) => changeBase(e.target.value)} aria-label="Base URL của lệnh cURL"
              className="flex-1 min-w-0 px-2 py-1.5 rounded-lg border border-gray-200 bg-white font-mono text-xs" />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] uppercase tracking-wider text-gray-400">Phiên bản</span>
            {VERSIONS.map((v) => <Chip key={v} active={versions.includes(v)} onClick={() => toggleIn('ver', versions, v)}>{v} <span className="opacity-60">{count((op) => op.version === v)}</span></Chip>)}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] uppercase tracking-wider text-gray-400">Phương thức</span>
            {METHODS.map((m) => <Chip key={m} active={methods.includes(m)} onClick={() => toggleIn('method', methods, m)}><span className="font-mono">{m}</span> <span className="opacity-60">{count((op) => op.method === m)}</span></Chip>)}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] uppercase tracking-wider text-gray-400">Quyền</span>
            {ROLES.map((r) => <Chip key={r} active={roles.includes(r)} onClick={() => toggleIn('role', roles, r)}>{ROLE_LABELS[r]} <span className="opacity-60">{count((op) => op.roles.includes(r))}</span></Chip>)}
          </div>
          {filtered && (
            <button type="button" onClick={clearAll} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-dashed border-gray-300 text-xs text-gray-600 hover:bg-white">
              <X className="w-3.5 h-3.5" /> Bỏ lọc
            </button>
          )}
        </div>
        <select className="lg:hidden w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white text-sm" value=""
          onChange={(e) => { if (e.target.value) jumpTo(e.target.value); }} aria-label="Đi tới nhóm API">
          <option value="">Đi tới nhóm…</option>
          {model.areas.map((area) => (
            <optgroup key={area.id} label={area.name}>
              {area.groups.map((group) => <option key={group.name} value={`grp-${group.order}`}>{group.name} ({group.ops.filter(matches).length})</option>)}
            </optgroup>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)] gap-6">
        <nav className="hidden lg:block sticky top-44 self-start max-h-[calc(100vh-14rem)] overflow-y-auto text-sm" aria-label="Nhóm API">
          {model.areas.map((area) => (
            <div key={area.id} className="mb-4">
              <p className="text-[11px] uppercase tracking-wider text-gray-400 font-semibold mb-1">{area.name}</p>
              {area.groups.map((group) => {
                const n = group.ops.filter(matches).length;
                return (
                  <button key={group.name} type="button" onClick={() => jumpTo(`grp-${group.order}`)}
                    className={`w-full flex justify-between gap-2 px-2 py-1 rounded-lg text-left hover:bg-white ${n ? 'text-gray-700' : 'text-gray-300'}`}>
                    <span className="truncate">{group.name}</span><span className="tabular-nums text-gray-400">{n}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="space-y-6 min-w-0">
          <section className="bg-white rounded-2xl border border-gray-100">
            <button type="button" onClick={() => setConventionsOpen(!conventionsOpen)} aria-expanded={conventionsOpen}
              className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left font-semibold text-gray-900">
              Quy ước chung: xác thực, quyền, dạng phản hồi, phân trang, mã lỗi
              <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${conventionsOpen ? 'rotate-180' : ''}`} />
            </button>
            {conventionsOpen && <div className="px-4 pb-4"><Markdown text={model.info.description} /></div>}
          </section>

          {shown.length === 0 && (
            <div className="text-center py-12 border border-dashed border-gray-300 rounded-2xl text-sm text-gray-500">
              Không có API nào khớp bộ lọc. Thử từ khoá khác hoặc bấm "Bỏ lọc".
            </div>
          )}

          {model.areas.map((area) => {
            const groups = area.groups.map((group) => ({ group, ops: group.ops.filter(matches) })).filter((g) => g.ops.length);
            if (!groups.length) return null;
            return (
              <div key={area.id} className="space-y-5">
                <p className="text-xs uppercase tracking-wider font-semibold text-primary-600">{area.name}</p>
                {groups.map(({ group, ops }) => (
                  <section key={group.name} id={`grp-${group.order}`} className="space-y-2 scroll-mt-48">
                    <h3 className="text-base font-bold text-gray-900 flex flex-wrap items-baseline gap-2">
                      {group.name} <span className="text-xs font-normal text-gray-400 tabular-nums">{ops.length === group.ops.length ? `${ops.length} API` : `${ops.length} / ${group.ops.length} API`}</span>
                    </h3>
                    {group.description && <p className="text-sm text-gray-500 max-w-3xl">{group.description}</p>}
                    <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
                      {ops.map((op) => (
                        <EndpointRow key={op.id} op={op} schemas={model.schemas} baseUrl={base}
                          open={openIds.has(op.id)} onToggle={() => toggleOp(op.id)} />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default ApiDocs;
