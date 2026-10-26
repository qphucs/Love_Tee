import { useState } from 'react';
import { ChevronRight, Copy, Check, Play, Loader2 } from 'lucide-react';
import { API_ORIGIN } from '../../../services/apiClient';
import { authStorage } from '../../../utils/authStorage';
import { ROLE_LABELS, constraintsOf, curlOf, schemaRefs, typeLabel } from './openApiModel';

export const METHOD_STYLES = {
  GET: 'bg-sky-50 text-sky-700 border-sky-200',
  POST: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PUT: 'bg-amber-50 text-amber-700 border-amber-200',
  PATCH: 'bg-violet-50 text-violet-700 border-violet-200',
  DELETE: 'bg-red-50 text-red-700 border-red-200',
};

const ROLE_STYLES = {
  public: 'text-emerald-700 border-emerald-200',
  auth: 'text-slate-600 border-slate-200',
  customer: 'text-pink-700 border-pink-200',
  staff: 'text-amber-700 border-amber-200',
  admin: 'text-gray-900 border-gray-300',
};

const IN_LABELS = { path: 'path', query: 'query', header: 'header', cookie: 'cookie' };

export const PathText = ({ path }) => {
  const match = path.match(/^(\/api\/v\d)(.*)$/);
  const rest = match ? match[2] || '/' : path;
  return (
    <span className="font-mono text-sm break-all">
      {match && <span className="text-gray-400">{match[1]}</span>}
      {rest.split(/(\{[^}]+\})/g).map((part, i) => (part.startsWith('{')
        ? <span key={i} className="text-pink-600">{part}</span> : <span key={i}>{part}</span>))}
    </span>
  );
};

export const RolePills = ({ roles }) => roles.map((role) => (
  <span key={role} className={`text-[11px] px-2 py-0.5 rounded-full border whitespace-nowrap ${ROLE_STYLES[role] || ROLE_STYLES.auth}`}>
    {ROLE_LABELS[role] || role}
  </span>
));

/** Type name with buttons for the component schemas it points to. */
const TypeText = ({ schema, open, onToggle }) => {
  const refs = schemaRefs(schema);
  const label = typeLabel(schema);
  if (!refs.length) return <span className="font-mono text-xs text-gray-600 break-all">{label}</span>;
  return (
    <span className="font-mono text-xs break-all">
      {label.split(new RegExp(`(${refs.join('|')})`)).map((part, i) => (refs.includes(part) ? (
        <button key={i} type="button" onClick={() => onToggle(part)} aria-expanded={open === part}
          className={`underline decoration-dotted ${open === part ? 'text-pink-700 font-semibold' : 'text-pink-600 hover:text-pink-700'}`}>{part}</button>
      ) : <span key={i} className="text-gray-600">{part}</span>))}
    </span>
  );
};

/** Fields of a component schema; nested types open below their row. */
export const SchemaTable = ({ name, schemas, depth = 0 }) => {
  const [openField, setOpenField] = useState(null);
  const schema = schemas[name];
  if (!schema) return <p className="text-xs text-gray-400">Không có mô tả kiểu {name}.</p>;
  if (schema.enum) return <p className="text-xs text-gray-600 font-mono">Giá trị: {schema.enum.join(' | ')}</p>;
  const properties = Object.entries(schema.properties || {});
  if (!properties.length) return <p className="text-xs text-gray-400">{name}: không có trường.</p>;
  const required = new Set(schema.required || []);
  return (
    <div className="overflow-x-auto border border-gray-100 rounded-xl bg-white">
      <table className="w-full text-xs">
        <thead className="bg-gray-50 text-gray-500">
          <tr><th className="text-left px-3 py-2 font-semibold">Trường</th><th className="text-left px-3 py-2 font-semibold">Kiểu</th><th className="text-left px-3 py-2 font-semibold">Ràng buộc / ghi chú</th></tr>
        </thead>
        <tbody>
          {properties.map(([field, value]) => {
            const key = `${field}:${openField?.type}`;
            const isOpen = openField?.field === field;
            return [
              <tr key={field} className="border-t border-gray-100 align-top">
                <td className="px-3 py-2 font-mono whitespace-nowrap">{field}{required.has(field) && <span className="text-pink-600" title="bắt buộc">*</span>}</td>
                <td className="px-3 py-2"><TypeText schema={value} open={isOpen ? openField.type : null}
                  onToggle={(type) => setOpenField(isOpen && openField.type === type ? null : { field, type })} /></td>
                <td className="px-3 py-2 text-gray-600">
                  {constraintsOf(value).map((rule) => <span key={rule} className="inline-block mr-1 mb-1 px-1.5 rounded bg-gray-100 text-gray-700">{rule}</span>)}
                  {value.description}
                </td>
              </tr>,
              isOpen && depth < 6 && (
                <tr key={key} className="bg-gray-50"><td colSpan={3} className="px-3 py-2 pl-6"><SchemaTable name={openField.type} schemas={schemas} depth={depth + 1} /></td></tr>
              ),
            ];
          })}
        </tbody>
      </table>
    </div>
  );
};

const SchemaBlock = ({ schema, schemas }) => {
  const refs = schemaRefs(schema);
  const [open, setOpen] = useState(refs[refs.length - 1] || null);
  return (
    <div className="space-y-2 min-w-0">
      <TypeText schema={schema} open={open} onToggle={(type) => setOpen(open === type ? null : type)} />
      {open && <SchemaTable name={open} schemas={schemas} />}
    </div>
  );
};

const CopyButton = ({ text }) => {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 1500);
    } catch {
      setDone(false);
    }
  };
  return (
    <button type="button" onClick={copy} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-200 bg-white text-xs text-gray-600 hover:bg-gray-50">
      {done ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />} {done ? 'Đã sao chép' : 'Sao chép'}
    </button>
  );
};

/** "Gọi thử" for GET only (reading never changes data), with the token of the signed-in admin. */
const TryGet = ({ op }) => {
  const pathParams = op.parameters.filter((p) => p.in === 'path');
  const queryParams = op.parameters.filter((p) => p.in === 'query');
  const [values, setValues] = useState(() => Object.fromEntries(op.parameters.map((p) => [p.name, p.schema.default != null ? String(p.schema.default) : ''])));
  const [state, setState] = useState(null);
  const call = async () => {
    const missing = pathParams.find((p) => !values[p.name]);
    if (missing) { setState({ error: `Nhập ${missing.name}` }); return; }
    const path = op.path.replace(/\{([^}]+)\}/g, (_, name) => encodeURIComponent(values[name]));
    const query = new URLSearchParams(queryParams.filter((p) => values[p.name]).map((p) => [p.name, values[p.name]]));
    const url = `${API_ORIGIN}${path}${query.toString() ? `?${query}` : ''}`;
    setState({ busy: true });
    try {
      const token = authStorage.getAccessToken();
      const response = await fetch(url, { headers: { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
      const text = await response.text();
      let body = text;
      try { body = JSON.stringify(JSON.parse(text), null, 2); } catch { /* not JSON */ }
      setState({ status: response.status, body: body.length > 20000 ? `${body.slice(0, 20000)}\n…` : body });
    } catch {
      setState({ error: 'Không kết nối được máy chủ' });
    }
  };
  return (
    <div className="space-y-2">
      {op.parameters.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {[...pathParams, ...queryParams].map((p) => (
            <label key={p.name} className="text-xs text-gray-600 min-w-0">
              <span className="font-mono">{p.name}{p.required && <span className="text-pink-600">*</span>}</span>
              <input value={values[p.name]} onChange={(e) => setValues({ ...values, [p.name]: e.target.value })}
                className="mt-1 w-full px-2 py-1.5 border border-gray-200 rounded-lg font-mono text-xs" />
            </label>
          ))}
        </div>
      )}
      <button type="button" onClick={call} disabled={state?.busy}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-900 text-white text-xs font-semibold disabled:opacity-60">
        {state?.busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />} Gọi thử (GET)
      </button>
      {state?.error && <p className="text-xs text-red-600">{state.error}</p>}
      {state?.status != null && (
        <div className="space-y-1">
          <p className={`text-xs font-semibold ${state.status < 400 ? 'text-emerald-700' : 'text-red-600'}`}>HTTP {state.status}</p>
          <pre className="bg-gray-900 text-gray-100 rounded-xl p-3 overflow-auto max-h-80 text-xs font-mono">{state.body}</pre>
        </div>
      )}
    </div>
  );
};

const Section = ({ title, children }) => (
  <div className="space-y-2 min-w-0">
    <h5 className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">{title}</h5>
    {children}
  </div>
);

const EndpointRow = ({ op, schemas, baseUrl, open, onToggle }) => {
  const curl = open ? curlOf(op, schemas, baseUrl) : '';
  return (
    <div id={op.id} className="border-t border-gray-100 first:border-t-0 scroll-mt-40">
      <button type="button" onClick={onToggle} aria-expanded={open}
        className={`w-full text-left px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2 hover:bg-gray-50 ${open ? 'bg-gray-50' : ''}`}>
        <span className="flex items-center gap-2 min-w-0 flex-1">
          <ChevronRight className={`w-4 h-4 shrink-0 text-gray-400 transition-transform ${open ? 'rotate-90' : ''}`} />
          <span className={`shrink-0 w-16 text-center text-[11px] font-bold font-mono border rounded-md py-0.5 ${METHOD_STYLES[op.method]}`}>{op.method}</span>
          <span className="min-w-0 flex flex-col">
            <PathText path={op.path} />
            <span className="text-xs text-gray-500">{op.summary}</span>
          </span>
        </span>
        <span className="flex flex-wrap gap-1 sm:justify-end pl-6 sm:pl-0">
          <span className={`text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded ${op.version === 'v2' ? 'bg-pink-600 text-white' : 'bg-gray-100 text-gray-500'}`}>{op.version}</span>
          {op.flag === 'stub' && <span className="text-[11px] px-2 py-0.5 rounded bg-amber-100 text-amber-800">Chưa làm</span>}
          {op.flag === 'legacy' && <span className="text-[11px] px-2 py-0.5 rounded bg-amber-100 text-amber-800">Giữ tương thích</span>}
          <RolePills roles={op.roles} />
        </span>
      </button>
      {open && (
        <div className="px-4 pb-5 pt-2 space-y-5 bg-white">
          {op.description && <p className="text-sm text-gray-700 max-w-3xl">{op.description}</p>}
          {op.parameters.length > 0 && (
            <Section title="Tham số">
              <div className="overflow-x-auto border border-gray-100 rounded-xl">
                <table className="w-full text-xs">
                  <thead className="bg-gray-50 text-gray-500"><tr>
                    <th className="text-left px-3 py-2 font-semibold">Vị trí</th><th className="text-left px-3 py-2 font-semibold">Tên</th>
                    <th className="text-left px-3 py-2 font-semibold">Kiểu</th><th className="text-left px-3 py-2 font-semibold">Bắt buộc</th>
                    <th className="text-left px-3 py-2 font-semibold">Mặc định</th><th className="text-left px-3 py-2 font-semibold">Ghi chú</th>
                  </tr></thead>
                  <tbody>
                    {op.parameters.map((p) => (
                      <tr key={`${p.in}-${p.name}`} className="border-t border-gray-100 align-top">
                        <td className="px-3 py-2"><span className="px-1.5 rounded bg-gray-100 text-gray-500 uppercase text-[10px]">{IN_LABELS[p.in] || p.in}</span></td>
                        <td className="px-3 py-2 font-mono">{p.name}</td>
                        <td className="px-3 py-2 font-mono text-gray-600">{typeLabel(p.schema)}</td>
                        <td className="px-3 py-2">{p.required ? 'Có' : '—'}</td>
                        <td className="px-3 py-2 font-mono">{p.schema.default != null ? String(p.schema.default) : '—'}</td>
                        <td className="px-3 py-2 text-gray-600">
                          {constraintsOf(p.schema).map((rule) => <span key={rule} className="inline-block mr-1 mb-1 px-1.5 rounded bg-gray-100 text-gray-700">{rule}</span>)}
                          {p.description}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>
          )}
          {op.body?.schema && (
            <Section title={`Body (${op.body.mediaType})${op.body.required ? '' : ' — không bắt buộc'}`}>
              <SchemaBlock schema={op.body.schema} schemas={schemas} />
            </Section>
          )}
          <Section title="Trả về">
            <div className="space-y-3">
              {op.responses.map((response) => (
                <div key={response.code} className="space-y-1">
                  <p className="text-xs"><span className={`font-mono font-semibold ${response.code.startsWith('2') ? 'text-emerald-700' : 'text-red-600'}`}>{response.code}</span>
                    <span className="text-gray-500"> · {response.description}</span></p>
                  {response.schema ? <SchemaBlock schema={response.schema} schemas={schemas} /> : <p className="text-xs text-gray-400">Không có nội dung.</p>}
                </div>
              ))}
            </div>
          </Section>
          <Section title="cURL mẫu (giá trị ví dụ)">
            <div className="flex justify-end"><CopyButton text={curl} /></div>
            <pre className="bg-gray-900 text-gray-100 rounded-xl p-3 overflow-x-auto text-xs font-mono">{curl}</pre>
          </Section>
          {op.method === 'GET' && (
            <Section title="Gọi thử với tài khoản admin đang đăng nhập">
              <TryGet op={op} />
            </Section>
          )}
        </div>
      )}
    </div>
  );
};

export default EndpointRow;
