// Sinh lại database/LoveTee_ERD_dbdiagram_Format.dbml từ CSDL thật.
// node gen_dbml.js <meta.json> <idx.json> <old.dbml> <out.dbml>
const fs = require("fs");
const path = require("path");
const [, , metaPath, idxPath, oldPath, outPath] = process.argv;
const docs = require(path.join(__dirname, "erd_docs.js"));
const read = p => JSON.parse(fs.readFileSync(p, "utf8").replace(/^\uFEFF/, ""));
const meta = read(metaPath);
const idx = read(idxPath);
const oldText = fs.readFileSync(oldPath, "utf8").replace(/\r\n/g, "\n");
const fail = m => { console.error("LỖI: " + m); process.exit(1); };

// ---------- ghi chú cũ (cột + bảng) ----------
const oldColNote = {}, oldTableNote = {}, oldTables = new Set();
for (const block of oldText.split(/\n(?=Table )/)) {
  const m = block.match(/^Table (\w+) \{/); if (!m) continue;
  const t = m[1]; oldTables.add(t);
  for (const line of block.split("\n")) {
    const c = line.match(/^  (\w+) [^\[]+\[(.*)\]\s*$/);
    if (!c) continue;
    const n = c[2].match(/note: (?:'((?:[^'\\]|\\.)*)'|"([^"]*)")/);
    if (n) oldColNote[`${t}.${c[1]}`] = (n[1] !== undefined ? n[1].replace(/\\'/g, "'") : n[2]);
  }
  const nb = block.match(/\n  Note: '''\n([\s\S]*?)\n  '''/);
  if (nb) {
    const free = nb[1].split("\n").map(l => l.replace(/^  /, "")).filter(l => !/^(CK|UQ|CHK)_\w*:/.test(l.trim()) && l.trim());
    if (free.length) oldTableNote[t] = free;
  }
}

function strip(s) {
  s = s.trim();
  for (;;) {
    if (!(s.startsWith("(") && s.endsWith(")"))) return s;
    let d = 0;
    for (let i = 0; i < s.length; i++) { if (s[i] === "(") d++; else if (s[i] === ")") { d--; if (d === 0 && i < s.length - 1) return s; } }
    s = s.slice(1, -1).trim();
  }
}
const q = s => `'${String(s).replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
function fmtDefault(def) {
  const s = strip(def);
  if (/^-?\d+(\.\d+)?$/.test(s)) return s;
  const str = s.match(/^N?'((?:[^']|'')*)'$/);
  if (str) return q(str[1].replace(/''/g, "'"));
  return "`" + s + "`";
}
function fmtType(c) {
  const t = c.type.toLowerCase();
  if (["varchar", "char", "varbinary"].includes(t)) return `${t}(${c.maxLen === -1 ? "max" : c.maxLen})`;
  if (["nvarchar", "nchar"].includes(t)) return `${t}(${c.maxLen === -1 ? "max" : c.maxLen / 2})`;
  if (["decimal", "numeric"].includes(t)) return `${t}(${c.prec},${c.scale})`;
  if (["datetime2", "time", "datetimeoffset"].includes(t)) return c.scale === 7 ? t : `${t}(${c.scale})`;
  return t;
}
const plain = html => html.split("<br>")[0].replace(/<[^>]+>/g, "").replace(/`/g, "").trim();

// ---------- phân hệ ----------
const order = [], groupOf = {};
for (const [key, label, , names] of docs.clusters) for (const n of names) { order.push(n); groupOf[n] = key; }
const metaBy = Object.fromEntries(meta.map(t => [t.table, t]));
if (order.length !== meta.length || order.some(n => !metaBy[n])) fail("phân hệ không khớp danh sách bảng");

const idxBy = {};
for (const i of idx) (idxBy[i.table] = idxBy[i.table] || []).push(i);

const out = [];
const nFk = meta.reduce((a, t) => a + (t.fks || []).length, 0);
out.push(`// LoveTee - database CouplesClothingDB_Reviewed, structure after migrations 001-041: ${meta.length} tables, ${nFk} foreign keys.`);
out.push(`// Generated on 22/12/2026 from the live database (columns, types, keys, indexes, check constraints). Paste into https://dbdiagram.io`);
out.push(`// Times are Vietnam time (Asia/Ho_Chi_Minh). Check constraints are listed in each table note.`);
out.push(`// Tables marked "ERD gốc, không dùng" come from the reviewed ERD and are kept in the database, but the app no longer uses them.`);
out.push("");

const refs = [];
for (const name of order) {
  const m = metaBy[name];
  const ix = idxBy[name] || [];
  const pk = ix.find(i => i.pk);
  const pkCols = pk ? pk.cols.map(c => c.c) : [];
  const inlineUq = new Set();
  const indexLines = [];
  if (pkCols.length > 1) indexLines.push(`(${pkCols.join(", ")}) [pk]`);
  for (const i of ix) {
    if (i.pk) continue;
    const cols = i.cols.map(c => c.c + (c.d ? " desc" : ""));
    const colExpr = i.cols.length === 1 && !i.cols[0].d ? i.cols[0].c : `(${cols.join(", ")})`;
    if (i.uniq && i.cols.length === 1 && !i.filterDef && !i.cols[0].d && !inlineUq.has(i.cols[0].c)) { inlineUq.add(i.cols[0].c); continue; }
    const s = [];
    if (i.uniq) s.push("unique");
    s.push(`name: ${q(i.name)}`);
    const notes = [];
    if (i.filterDef) notes.push("WHERE " + i.filterDef);
    if (i.incl && i.incl.length) notes.push("INCLUDE (" + i.incl.map(c => c.c).join(", ") + ")");
    if (notes.length) s.push(`note: ${q(notes.join(" "))}`);
    indexLines.push(`${colExpr} [${s.join(", ")}]`);
  }
  out.push(`Table ${name} {`);
  for (const c of m.columns) {
    const s = [];
    if (pkCols.length === 1 && pkCols[0] === c.name) s.push("pk");
    if (c.identity) s.push("increment");
    if (!c.nullable && !(pkCols.length === 1 && pkCols[0] === c.name)) s.push("not null");
    if (inlineUq.has(c.name)) s.push("unique");
    if (c.default != null) s.push(`default: ${fmtDefault(c.default)}`);
    let note = oldColNote[`${name}.${c.name}`];
    if (c.computed && (!note || !/computed/i.test(note))) note = `computed: ${strip(c.computedDef)}` + (note ? `; ${note}` : "");
    if (note) s.push(`note: ${q(note)}`);
    out.push(`  ${c.name} ${fmtType(c)}${s.length ? ` [${s.join(", ")}]` : ""}`);
  }
  if (indexLines.length) { out.push("", "  indexes {"); indexLines.forEach(l => out.push("    " + l)); out.push("  }"); }
  const noteLines = [];
  if (docs.legacy.includes(name)) noteLines.push("ERD gốc, không dùng: bảng của ERD đã duyệt, vẫn giữ trong CSDL; ứng dụng hiện tại không dùng.");
  if (oldTableNote[name]) noteLines.push(...oldTableNote[name]);
  else if (!oldTables.has(name) && docs.docs[name]) noteLines.push(plain(docs.docs[name].desc));
  for (const ck of m.checks || []) noteLines.push(`${ck.name}: ${ck.definition}`);
  if (noteLines.some(l => l.includes("'''"))) fail(`ghi chú ${name} chứa '''`);
  if (noteLines.length) { out.push("", "  Note: '''"); noteLines.forEach(l => out.push("  " + l)); out.push("  '''"); }
  out.push("}", "");
  for (const f of m.fks || []) {
    const col = f.cols[0].c;
    const oneToOne = ix.some(i => !i.pk && i.uniq && i.cols.length === 1 && i.cols[0].c === col && (!i.filterDef || i.filterDef === `([${col}] IS NOT NULL)`));
    const act = f.onDelete === "NO_ACTION" ? "" : ` [delete: ${f.onDelete.toLowerCase().replace("_", " ")}]`;
    refs.push(`Ref ${f.name}: ${name}.${col} ${oneToOne ? "-" : ">"} ${f.refTable}.${f.cols[0].r}${act}`);
  }
}
out.push(...refs, "");
for (const [key, label, , names] of docs.clusters) {
  out.push(`// ${label}`, `TableGroup ${key} {`);
  names.forEach(n => out.push("  " + n));
  out.push("}", "");
}
fs.writeFileSync(outPath, out.join("\n"));
console.log(JSON.stringify({ tables: order.length, refs: refs.length, indexes: idx.length, oneToOne: refs.filter(r => / - /.test(r)).length }));
