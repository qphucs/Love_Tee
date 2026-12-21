// Sinh lại database/ERD_Love_Tee.html từ cấu trúc thật của SQL Server (meta.json).
// node gen_erd.js <erd.html> <meta.json> <old_schema.json> <out.html>
const fs = require("fs");
const path = require("path");
const [, , htmlPath, metaPath, oldPath, outPath] = process.argv;
const docs = require(path.join(__dirname, "erd_docs.js"));

let html = fs.readFileSync(htmlPath, "utf8");
const meta = JSON.parse(fs.readFileSync(metaPath, "utf8").replace(/^\uFEFF/, ""));
const old = JSON.parse(fs.readFileSync(oldPath, "utf8"));
const oldByName = Object.fromEntries(old.tables.map(t => [t.name, t]));
const metaByName = Object.fromEntries(meta.map(t => [t.table, t]));

function fail(msg) { console.error("LỖI: " + msg); process.exit(1); }
function stripParens(s) {
  if (s == null) return null;
  s = s.trim();
  while (s.startsWith("(") && s.endsWith(")")) {
    // chỉ bỏ cặp ngoặc bao trọn biểu thức
    let depth = 0, wraps = true;
    for (let i = 0; i < s.length; i++) {
      if (s[i] === "(") depth++;
      else if (s[i] === ")") { depth--; if (depth === 0 && i < s.length - 1) { wraps = false; break; } }
    }
    if (!wraps) break;
    s = s.slice(1, -1).trim();
  }
  return s;
}
function fmtType(c) {
  const t = c.type.toLowerCase();
  if (t === "varchar" || t === "char" || t === "varbinary") return `${t.toUpperCase()}(${c.maxLen === -1 ? "MAX" : c.maxLen})`;
  if (t === "nvarchar" || t === "nchar") return `${t.toUpperCase()}(${c.maxLen === -1 ? "MAX" : c.maxLen / 2})`;
  if (t === "decimal" || t === "numeric") return `${t.toUpperCase()}(${c.prec},${c.scale})`;
  if (t === "datetime2" || t === "time" || t === "datetimeoffset") return c.scale === 7 ? t.toUpperCase() : `${t.toUpperCase()}(${c.scale})`;
  return t.toUpperCase();
}

// ---------- phân hệ: mỗi bảng đúng một phân hệ ----------
const seen = new Map();
for (const [key, , , names] of docs.clusters) for (const n of names) {
  if (seen.has(n)) fail(`bảng ${n} nằm ở 2 phân hệ`);
  if (!metaByName[n]) fail(`bảng ${n} không có trong CSDL`);
  seen.set(n, key);
}
for (const t of meta) if (!seen.has(t.table)) fail(`bảng ${t.table} chưa có phân hệ`);

// ---------- dựng bảng ----------
const CARD_W = 280, ROW_H = 25, HEAD_H = 32, GAP_Y = 70, GAP_X = 130, CLUSTER_GAP = 260, MAX_COL_H = 2350, MARGIN = 100;
const cardH = t => HEAD_H + t.columns.length * ROW_H;
const tables = [];
let x = MARGIN, maxBottom = 0;
for (const [key, , , names] of docs.clusters) {
  let y = MARGIN, colStarted = false;
  for (const name of names) {
    const m = metaByName[name];
    const pkIdx = (m.indexes || []).find(i => i.pk);
    const pkCols = pkIdx ? pkIdx.cols.map(c => c.c) : [];
    const fkByCol = {};
    for (const f of m.fks || []) {
      if (f.cols.length !== 1) fail(`FK nhiều cột ${name}.${f.name}`);
      if (fkByCol[f.cols[0].c]) fail(`cột ${name}.${f.cols[0].c} có 2 FK`);
      fkByCol[f.cols[0].c] = { ref: `${f.refTable}.${f.cols[0].r}`, onDelete: f.onDelete };
    }
    const uniques = (m.indexes || []).filter(i => !i.pk && i.uniq).map(i => ({ name: i.name, cols: i.cols.map(c => c.c), filter: i.filtered ? stripParens(i.filterDef) : null }));
    // UNIQUE một cột: không điều kiện, hoặc chỉ bỏ qua NULL -> thật sự duy nhất (quan hệ 1:1).
    // UNIQUE kèm điều kiện khác (vd chỉ địa chỉ mặc định) -> vẫn là N:1, đánh dấu UQ* kèm điều kiện.
    const singleUq = new Set(), condUq = {};
    for (const u of uniques.filter(u => u.cols.length === 1)) {
      const c = u.cols[0];
      if (!u.filter || u.filter === `[${c}] IS NOT NULL`) singleUq.add(c); else condUq[c] = u.filter;
    }
    const columns = m.columns.map(c => {
      const col = { name: c.name, type: fmtType(c) };
      if (pkCols.includes(c.name)) col.pk = true;
      if (fkByCol[c.name]) { col.fk = fkByCol[c.name].ref; if (fkByCol[c.name].onDelete !== "NO_ACTION") col.onDelete = fkByCol[c.name].onDelete.replace("_", " "); }
      if (singleUq.has(c.name)) col.uq = true;
      if (condUq[c.name]) col.uqWhere = condUq[c.name];
      if (!c.nullable) col.notNull = true;
      if (c.identity) col.identity = true;
      if (c.default != null) col.default = stripParens(c.default);
      if (c.computed) col.computed = stripParens(c.computedDef);
      return col;
    });
    const d = docs.docs[name] || {};
    const o = oldByName[name];
    const desc = d.desc || (o && o.desc);
    const ui = d.ui || (o && o.uiLocation);
    if (!desc || !ui) fail(`bảng ${name} thiếu mô tả / giao diện`);
    const t = {
      name, cluster: key, x: 0, y: 0, isNew: !o, legacy: docs.legacy.includes(name),
      desc, uiLocation: ui, columns, uniques,
      checks: (m.checks || []).map(ck => stripParens(ck.definition)),
    };
    const h = cardH(t);
    if (colStarted && y + h > MAX_COL_H) { x += CARD_W + GAP_X; y = MARGIN; }
    t.x = x; t.y = y; colStarted = true;
    y += h + GAP_Y; maxBottom = Math.max(maxBottom, t.y + h);
    tables.push(t);
  }
  x += CARD_W + CLUSTER_GAP;
}
const W = Math.ceil((x - CLUSTER_GAP + CARD_W + MARGIN) / 100) * 100;
const H = Math.ceil((maxBottom + MARGIN) / 100) * 100;
const nTables = tables.length;
const nFk = tables.reduce((a, t) => a + t.columns.filter(c => c.fk).length, 0);
const nCols = tables.reduce((a, t) => a + t.columns.length, 0);
const metaFk = meta.reduce((a, t) => a + (t.fks || []).length, 0);
if (nTables !== meta.length || nFk !== metaFk) fail("số bảng / FK không khớp CSDL");
for (const t of tables) for (const c of t.columns) if (c.fk) {
  const [rt, rc] = c.fk.split(".");
  const target = tables.find(x => x.name === rt);
  if (!target || !target.columns.some(x => x.name === rc)) fail(`FK ${t.name}.${c.name} trỏ tới cột không có`);
}

// ---------- thay vào HTML ----------
function replaceOnce(from, to, label) {
  const n = typeof from === "string" ? html.split(from).length - 1 : (html.match(new RegExp(from.source, from.flags.includes("g") ? from.flags : from.flags + "g")) || []).length;
  if (n !== 1) fail(`[${label}] tìm thấy ${n} chỗ, cần đúng 1`);
  html = html.replace(from, to);
}
const today = process.env.ERD_DATE || "22/12/2026";

replaceOnce(/<title>[^<]*<\/title>/, `<title>LoveTee / CouplesClothing — Sơ Đồ Cơ Sở Dữ Liệu ERD Tương Tác (${nTables} Bảng)</title>`, "title");
replaceOnce(/<span class="brand-badge" id="lblTotalTablesHeader">[^<]*<\/span>/,
  `<span class="brand-badge" id="lblTotalTablesHeader">${nTables} BẢNG · ${nFk} KHÓA NGOẠI</span>\n      <span class="brand-badge" style="border-color: var(--text-muted); color: var(--text-secondary); background: transparent;" title="Cột, kiểu, khóa và ràng buộc lấy trực tiếp từ CSDL CouplesClothingDB_Reviewed">Theo CSDL ngày ${today}</span>`, "badge");

const pills = [`<div class="pill-item active" onclick="setCluster('ALL', event)"><span>Tất Cả (${nTables})</span></div>`]
  .concat(docs.clusters.map(([key, label, hex, names]) => `    <div class="pill-item" onclick="setCluster('${key}', event)"><span class="pill-dot" style="background: ${hex};"></span><span>${label} (${names.length})</span></div>`))
  .concat([`    <div class="pill-item" onclick="setCluster('NEW', event)" title="Bảng thêm sau ERD gốc"><span class="pill-dot" style="background: #22c55e;"></span><span>Bảng mới so với ERD gốc (${tables.filter(t => t.isNew).length})</span></div>`])
  .join("\n");
replaceOnce(/<div class="pill-item active" onclick="setCluster\('ALL', event\)">[\s\S]*?Ví LoveTee \(5\)<\/span><\/div>/, pills, "pills");

// schema
const start = html.indexOf("const DB_SCHEMA = {");
const end = html.indexOf("    // ==========================================\n    // UI LOGIC");
if (start < 0 || end < 0) fail("không thấy DB_SCHEMA");
const schemaJs = "const DB_SCHEMA = " + JSON.stringify({ generatedFrom: "CouplesClothingDB_Reviewed", generatedAt: today, canvas: { width: W, height: H }, tables }, null, 2).replace(/\n/g, "\n    ") + ";\n\n";
html = html.slice(0, start) + schemaJs + html.slice(end);

replaceOnce(/const CLUSTER_NAMES = \{[\s\S]*?\};/, "const CLUSTER_NAMES = " + JSON.stringify(Object.fromEntries(docs.clusters.map(c => [c[0], c[1]]))) + ";", "names");
replaceOnce(/const CLUSTER_HEX = \{[\s\S]*?\};/, "const CLUSTER_HEX = " + JSON.stringify(Object.fromEntries(docs.clusters.map(c => [c[0], c[2]]))) + ";\n    const CANVAS_W = DB_SCHEMA.canvas.width, CANVAS_H = DB_SCHEMA.canvas.height;\n    const inFilter = (t, f) => f === \"ALL\" || (f === \"NEW\" ? t.isNew : t.cluster === f);", "hex");

// kích thước khung vẽ
replaceOnce(".canvas { position: absolute; top: 0; left: 0; transform-origin: 0 0; width: 5500px; height: 3500px; }", `.canvas { position: absolute; top: 0; left: 0; transform-origin: 0 0; width: ${W}px; height: ${H}px; }`, "css canvas");
replaceOnce("svg.connections-layer { position: absolute; top: 0; left: 0; width: 5500px; height: 3500px;", `svg.connections-layer { position: absolute; top: 0; left: 0; width: ${W}px; height: ${H}px;`, "css svg");
replaceOnce("const scaleX = w / 5500; const scaleY = h / 3500;", "const scaleX = w / CANVAS_W; const scaleY = h / CANVAS_H;", "lens");
replaceOnce("ctx.fillRect(t.x * (w / 5500), t.y * (h / 3500), 270 * (w / 5500), 120 * (h / 3500));", "ctx.fillRect(t.x * (w / CANVAS_W), t.y * (h / CANVAS_H), 280 * (w / CANVAS_W), (32 + t.columns.length * 25) * (h / CANVAS_H));", "minimap");
replaceOnce('viewBox="0 0 5500 3500" width="5500" height="3500"', 'viewBox="0 0 ${CANVAS_W} ${CANVAS_H}" width="${CANVAS_W}" height="${CANVAS_H}"', "svg export");
replaceOnce("c.width = 11000; c.height = 7000;", "c.width = CANVAS_W * 2; c.height = CANVAS_H * 2;", "png");

// lọc theo phân hệ (thêm lọc "Bảng mới")
replaceOnce('if (state.filter !== "ALL" && table.cluster !== state.filter) return;', "if (!inFilter(table, state.filter)) return;", "filter dom");
replaceOnce('fitTablesToView(state.filter === "ALL" ? DB_SCHEMA.tables : DB_SCHEMA.tables.filter(t => t.cluster === state.filter), true, state.filter === "ALL" ? 0.6 : 0.95);',
  'fitTablesToView(DB_SCHEMA.tables.filter(t => inFilter(t, state.filter)), true, state.filter === "ALL" ? 0.6 : 0.95);', "filter reset");
replaceOnce('fitTablesToView(clusterName === "ALL" ? DB_SCHEMA.tables : DB_SCHEMA.tables.filter(t => t.cluster === clusterName), true, clusterName === "ALL" ? 0.6 : 0.95);',
  'fitTablesToView(DB_SCHEMA.tables.filter(t => inFilter(t, clusterName)), true, clusterName === "ALL" ? 0.6 : 0.95);', "filter set");
replaceOnce('const vTbl = DB_SCHEMA.tables.filter(t => state.filter === "ALL" || t.cluster === state.filter);', "const vTbl = DB_SCHEMA.tables.filter(t => inFilter(t, state.filter));", "filter export");
replaceOnce('fitTablesToView(DB_SCHEMA.tables, false, 0.6);\n  </script>', 'fitTablesToView(DB_SCHEMA.tables, false, 0.25);\n  </script>', "initial zoom");
replaceOnce('onclick="fitTablesToView(DB_SCHEMA.tables, true, 0.6)"', 'onclick="fitTablesToView(DB_SCHEMA.tables, true, 0.25)"', "fit all");

// thẻ bảng: màu phân hệ, nhãn bảng cũ không dùng / bảng mới
replaceOnce('card.className = "table-card"; card.id', 'card.className = "table-card" + (table.legacy ? " legacy" : ""); card.id', "card class");
replaceOnce('<div class="table-header cluster-${table.cluster.toLowerCase()}">', '<div class="table-header" style="background:${CLUSTER_HEX[table.cluster]}">', "card header");
replaceOnce('<span style="font-size:8.5px;padding:1px 5px;background:rgba(0,0,0,0.3);border-radius:3px;">${CLUSTER_NAMES[table.cluster] || table.cluster}</span>',
  '<span style="font-size:8.5px;padding:1px 5px;background:rgba(0,0,0,0.3);border-radius:3px;white-space:nowrap;">${table.legacy ? "ERD gốc · không dùng" : (table.isNew ? "Mới" : (CLUSTER_NAMES[table.cluster] || table.cluster))}</span>', "card tag");
replaceOnce("    .table-card.dimmed { opacity: 0.15 !important; }", "    .table-card.dimmed { opacity: 0.15 !important; }\n    .table-card.legacy { border-style: dashed; border-color: #64748b; }\n    .table-card.legacy .table-header { filter: grayscale(0.65); }", "css legacy");

// ngăn chi tiết: mặc định / cột tính toán, UNIQUE, CHECK, ON DELETE
replaceOnce("<td><span style=\"font-size:10px;color:${c.notNull ? '#f87171' : 'var(--text-muted)'}\">${c.notNull ? 'NOT NULL' : 'NULL'}</span></td>\n        </tr>",
  "<td><span style=\"font-size:10px;color:${c.notNull ? '#f87171' : 'var(--text-muted)'}\">${c.notNull ? 'NOT NULL' : 'NULL'}</span></td>\n          <td style=\"font-size:10px;color:var(--text-secondary);\">${c.identity ? 'IDENTITY ' : ''}${c.computed ? 'AS ' + escapeHtml(c.computed) : ''}${c.default ? 'DEFAULT ' + escapeHtml(c.default) : ''}</td>\n        </tr>", "drawer col");
replaceOnce("<thead><tr><th>Tên Cột</th><th>Kiểu DL</th><th>Ràng Buộc</th><th>Null</th></tr></thead>", "<thead><tr><th>Tên Cột</th><th>Kiểu DL</th><th>Ràng Buộc</th><th>Null</th><th>Mặc định / Tính toán</th></tr></thead>", "drawer head");
replaceOnce("${c.fk ? '<span class=\"badge badge-fk\">FK: ' + c.fk + '</span>' : ''}", "${c.fk ? '<span class=\"badge badge-fk\">FK: ' + c.fk + (c.onDelete ? ' · ON DELETE ' + c.onDelete : '') + '</span>' : ''}", "drawer fk");
replaceOnce('<div class="script-box-text">${table.desc}</div>\n        </div>',
  '<div class="script-box-text">${table.desc}</div>\n        </div>\n        ${table.isNew ? \'<div class="panel-section" style="border-left: 3px solid #22c55e;"><div style="font-size: 12px; font-weight: 600;">Bảng mới, thêm sau ERD gốc.</div></div>\' : \'\'}', "drawer new");
replaceOnce('            <tbody>${colsHtml}</tbody>\n          </table>\n        </div>\n      `;',
  '            <tbody>${colsHtml}</tbody>\n          </table>\n        </div>\n        ${table.uniques.length ? `<div class="panel-section"><div class="panel-section-title">Khóa Duy Nhất (UNIQUE)</div>${table.uniques.map(u => `<div class="rel-card"><div class="rel-card-title">${u.cols.join(" + ")}</div>${u.filter ? `<div class="rel-card-desc">Chỉ áp dụng khi: ${escapeHtml(u.filter)}</div>` : ""}</div>`).join("")}</div>` : ""}\n        ${table.checks.length ? `<div class="panel-section"><div class="panel-section-title">Ràng Buộc CHECK (${table.checks.length})</div>${table.checks.map(ck => `<div class="rel-card"><code style="font-size:10.5px;white-space:pre-wrap;word-break:break-word;">${escapeHtml(ck)}</code></div>`).join("")}</div>` : ""}\n      `;', "drawer extra");
replaceOnce("    // INTERACTION & UTIL\n", "    // INTERACTION & UTIL\n    function escapeHtml(s) { return String(s).replace(/&/g, \"&amp;\").replace(/</g, \"&lt;\").replace(/>/g, \"&gt;\"); }\n", "escape");

replaceOnce("else if (col.uq) badge = '<span class=\"badge badge-uq\" title=\"Duy nhất (UQ)\">UQ</span>';", "else if (col.uq) badge = '<span class=\"badge badge-uq\" title=\"Duy nhất (UQ)\">UQ</span>';\n          else if (col.uqWhere) badge = `<span class=\"badge badge-uq\" title=\"Duy nhất khi: ${col.uqWhere}\">UQ*</span>`;", "uq*");
replaceOnce("${c.uq ? '<span class=\"badge badge-uq\">UQ</span>' : ''}", "${c.uq ? '<span class=\"badge badge-uq\">UQ</span>' : ''}${c.uqWhere ? '<span class=\"badge badge-uq\" title=\"Duy nhất khi: ' + escapeHtml(c.uqWhere) + '\">UQ*</span>' : ''}", "uq*");
fs.writeFileSync(outPath, html);
console.log(JSON.stringify({ tables: nTables, fks: nFk, columns: nCols, canvas: [W, H], newTables: tables.filter(t => t.isNew).length, legacy: tables.filter(t => t.legacy).length }));
