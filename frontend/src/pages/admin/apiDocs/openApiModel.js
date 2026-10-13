// Turns the OpenAPI spec of GET /api/v1/admin/api-docs into what the "Tài liệu API" page shows.
// No API data lives in the bundle: everything below reads the spec fetched when the page opens.

export const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
export const ROLES = ['public', 'auth', 'customer', 'staff', 'admin'];
export const ROLE_LABELS = { public: 'Công khai', auth: 'Đã đăng nhập', customer: 'Khách hàng', staff: 'Nhân viên', admin: 'Admin' };
export const VERSIONS = ['v1', 'v2'];

const refName = (ref) => (ref ? ref.split('/').pop() : null);

/** Lower case without Vietnamese marks, for searching. */
export const fold = (text) => String(text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');

/** First schema of a content map (application/json, multipart...). */
const contentSchema = (content) => {
  if (!content) return null;
  const [mediaType, media] = Object.entries(content)[0] || [];
  return media ? { mediaType, schema: media.schema || null } : null;
};

/** "List<CustomerSummary>", "V2PageCustomerSummary", "string (date-time)"... */
export const typeLabel = (schema) => {
  if (!schema) return '—';
  if (schema.$ref) return refName(schema.$ref);
  if (schema.type === 'array') return `List<${typeLabel(schema.items)}>`;
  if (schema.type === 'object' && schema.additionalProperties) return `Map<string, ${typeLabel(schema.additionalProperties)}>`;
  if (schema.allOf?.length === 1) return typeLabel(schema.allOf[0]);
  return schema.format ? `${schema.type} (${schema.format})` : schema.type || 'object';
};

/** Names of the component schemas a schema points to (for the "open the nested type" buttons). */
export const schemaRefs = (schema) => {
  if (!schema) return [];
  if (schema.$ref) return [refName(schema.$ref)];
  if (schema.items) return schemaRefs(schema.items);
  if (schema.additionalProperties && typeof schema.additionalProperties === 'object') return schemaRefs(schema.additionalProperties);
  if (schema.allOf) return schema.allOf.flatMap(schemaRefs);
  return [];
};

/** Constraints shown next to a field / parameter. */
export const constraintsOf = (schema) => {
  if (!schema) return [];
  const rules = [];
  if (schema.enum) rules.push(`một trong: ${schema.enum.join(' | ')}`);
  if (schema.minLength && schema.maxLength != null) rules.push(`${schema.minLength}–${schema.maxLength} ký tự`);
  else if (schema.maxLength != null) rules.push(`tối đa ${schema.maxLength} ký tự`);
  else if (schema.minLength) rules.push(`tối thiểu ${schema.minLength} ký tự`);
  if (schema.minimum != null) rules.push(`≥ ${schema.minimum}`);
  if (schema.maximum != null) rules.push(`≤ ${schema.maximum}`);
  if (schema.minItems) rules.push(`ít nhất ${schema.minItems} phần tử`);
  if (schema.maxItems != null) rules.push(`tối đa ${schema.maxItems} phần tử`);
  if (schema.pattern) rules.push(`mẫu ${schema.pattern}`);
  return rules;
};

export function buildModel(spec) {
  const schemas = spec.components?.schemas || {};
  const areaNames = Object.fromEntries((spec['x-areas'] || []).map((area) => [area.id, area.name]));
  const groups = (spec.tags || [])
    .map((tag, index) => ({ name: tag.name, description: tag.description, area: tag['x-area'] || 'admin', order: tag['x-order'] ?? index, ops: [] }))
    .sort((a, b) => a.order - b.order);
  const groupByName = Object.fromEntries(groups.map((group) => [group.name, group]));

  const ops = [];
  Object.entries(spec.paths || {}).forEach(([path, item]) => {
    Object.entries(item).forEach(([method, op]) => {
      if (!METHODS.includes(method.toUpperCase())) return;
      const parameters = (op.parameters || []).map((parameter) => ({
        in: parameter.in, name: parameter.name, required: Boolean(parameter.required),
        schema: parameter.schema || {}, description: parameter.description || '',
      }));
      const body = op.requestBody ? { required: Boolean(op.requestBody.required), ...contentSchema(op.requestBody.content) } : null;
      const responses = Object.entries(op.responses || {}).map(([code, response]) => ({
        code, description: response.description || '', ...(contentSchema(response.content) || {}),
      }));
      const entry = {
        id: `${method.toUpperCase()} ${path}`.replace(/[^A-Za-z0-9._~-]+/g, '-'),
        method: method.toUpperCase(), path, summary: op.summary || '', description: op.description || '',
        group: op.tags?.[0] || '', roles: op['x-roles'] || [], version: op['x-version'] || (path.startsWith('/api/v2/') ? 'v2' : 'v1'),
        flag: op['x-flag'] || null, secured: Boolean(op.security?.length), parameters, body, responses,
      };
      entry.search = fold([entry.method, entry.version, path, entry.summary, entry.description, entry.group,
        ...parameters.map((p) => `${p.name} ${p.description}`), body ? typeLabel(body.schema) : ''].join(' '));
      ops.push(entry);
      (groupByName[entry.group] || groups[groups.length - 1])?.ops.push(entry);
    });
  });
  const methodOrder = (m) => METHODS.indexOf(m);
  groups.forEach((group) => group.ops.sort((a, b) => a.path.localeCompare(b.path) || methodOrder(a.method) - methodOrder(b.method)));
  const areas = (spec['x-areas'] || [{ id: 'admin', name: 'API' }]).map((area) => ({
    id: area.id, name: areaNames[area.id] || area.id, groups: groups.filter((group) => group.area === area.id),
  }));
  return { info: spec.info || {}, server: spec.servers?.[0]?.url || '', schemas, groups, areas, ops };
}

/** Example JSON of a schema, for the cURL samples (values are examples, not data). */
export function sampleOf(schema, schemas, name = '', depth = 0) {
  if (!schema || depth > 8) return null;
  // a $ref is not a level of nesting (the depth guards against recursive types)
  if (schema.$ref) return sampleOf(schemas[refName(schema.$ref)], schemas, name, depth);
  if (schema.allOf?.length) return sampleOf(schema.allOf[0], schemas, name, depth);
  if (schema.example !== undefined) return schema.example;
  if (schema.default !== undefined) return schema.default;
  if (schema.enum) return schema.enum[0];
  const n = name.toLowerCase();
  switch (schema.type) {
    case 'array': return [sampleOf(schema.items, schemas, name.replace(/s$/, ''), depth + 1)];
    case 'boolean': return true;
    case 'integer': return /id$/.test(n) ? 1 : /quantity|copies/.test(n) ? 1 : 0;
    case 'number': return /cash|amount|price|total|value/.test(n) ? 100000 : 0;
    case 'string':
      if (schema.format === 'date') return '2026-10-11';
      if (schema.format === 'date-time') return '2026-10-11T09:00:00';
      if (schema.format === 'binary') return '@file';
      if (/email/.test(n)) return 'ten@example.com';
      if (/phone/.test(n)) return '0912345678';
      if (/password/.test(n)) return '<mật khẩu>';
      if (/token/.test(n)) return '<refreshToken>';
      return 'text';
    default: {
      const properties = schema.properties || {};
      return Object.fromEntries(Object.entries(properties).map(([key, value]) => [key, sampleOf(value, schemas, key, depth + 1)]));
    }
  }
}

/** cURL of an operation with the <accessToken> placeholder (never the real token). */
export function curlOf(op, schemas, baseUrl) {
  const base = (baseUrl || '').replace(/\/+$/, '');
  const query = op.parameters
    .filter((p) => p.in === 'query' && (p.required || /^(page|size)$/.test(p.name)))
    .map((p) => `${p.name}=${encodeURIComponent(p.schema.default ?? sampleOf(p.schema, schemas, p.name) ?? '')}`);
  const url = base + op.path.replace(/\{[^}]+\}/g, '1') + (query.length ? `?${query.join('&')}` : '');
  const lines = [`curl -X ${op.method} '${url}'`];
  if (op.secured) lines.push(`  -H 'Authorization: Bearer <accessToken>'`);
  if (op.body?.mediaType?.startsWith('multipart')) {
    Object.entries(op.body.schema?.properties || {}).forEach(([key, value]) => {
      lines.push(value.format === 'binary' ? `  -F '${key}=@anh.png'` : `  -F '${key}=...'`);
    });
  } else if (op.body?.schema) {
    const sample = JSON.stringify(sampleOf(op.body.schema, schemas, 'body'), null, 2);
    lines.push(`  -H 'Content-Type: application/json'`);
    lines.push(`  -d '${sample.replace(/'/g, "'\\''")}'`);
  }
  return lines.join(' \\\n');
}
