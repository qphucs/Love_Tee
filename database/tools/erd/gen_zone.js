// ERD một trang A3: mỗi phân hệ một khung, đường nối vuông góc chỉ nằm trong khung.
// node gen_zone.js <schema.json> <out.html>
const fs = require("fs");
const path = require("path");
const [, , schemaPath, outPath] = process.argv;
const S = JSON.parse(fs.readFileSync(schemaPath, "utf8"));
const docs = require(path.join(__dirname, "erd_docs.js"));
const T = Object.fromEntries(S.tables.map(t => [t.name, t]));
const COLOR = Object.fromEntries(docs.clusters.map(c => [c[0], c[2]]));
const CLNAME = Object.fromEntries(docs.clusters.map(c => [c[0], c[1]]));
const fail = m => { console.error("LỖI: " + m); process.exit(1); };

const PW = 1587, PH = 1123, MX = 14, TOP = 58, BOTTOM = PH - 30;
const ROW = 12, HEAD = 16, CW = 124, GW = 100, GH = 16, VGAP = 7, ZPAD = 7, ZHEAD = 18, LANE = 3.6, GUT_MIN = 18;
const fit = (txt, w, base, k) => Math.min(base, +(w / (txt.length * k)).toFixed(2));
const keyCols = t => t.columns.filter(c => c.pk || c.fk);

// mỗi khung: các cột trái -> phải; "~bảng" = ô tham chiếu tới bảng ở khung khác
const ZONES = {
  USERS: [["accounts"], ["customer_profiles", "notifications"], ["customer_addresses", "love_id_changes"]],
  STAFF: [["~accounts"], ["staff_profiles", "store_settings", "work_shift_templates"], ["work_schedules", "timesheet_adjustments"]],
  CATALOG: [["categories", "product_colors", "product_sizes"], ["products", "product_images", "product_bundles"], ["product_variants", "bundle_items"]],
  INVENTORY: [["~product_variants", "~accounts"], ["inventories", "stock_movements"], ["stock_documents", "~invoices", "~accounts"]],
  PROMO: [["~product_variants", "vouchers", "promotions", "~accounts"], ["customer_vouchers", "promotion_products"], ["~customer_profiles", "~couples", "~milestones", "card_flip_plays", "~products"]],
  SALES: [["~customer_profiles", "~staff_profiles", "~pos_shifts", "~couples", "~customer_bank_accounts", "~accounts"], ["invoices", "invoice_refunds", "invoice_histories"], ["invoice_details", "invoice_vouchers", "payment_transactions", "cart_items"], ["~product_variants", "~product_bundles", "~custom_requests", "~custom_request_items", "~vouchers", "~customer_vouchers", "~customer_profiles"]],
  POS: [["~staff_profiles", "~work_schedules"], ["pos_shifts", "pos_cash_movements", "pos_sale_holds", "pos_transfer_requests"], ["~accounts", "~invoices"]],
  AFTER_SALES: [["~customer_profiles", "~customer_bank_accounts", "~staff_profiles", "~pos_shifts", "~invoice_refunds", "~accounts"], ["return_requests", "return_request_images", "return_request_lines", "pos_returns", "pos_return_lines"], ["~invoices", "~invoice_details", "~product_variants", "~customer_profiles", "~products", "~accounts"], ["invoice_returns", "invoice_return_items", "reviews", "review_images"]],
  WALLET: [["~customer_profiles", "~accounts"], ["customer_bank_accounts", "wallet_withdrawals", "wallet_transactions", "wallet_topups"], ["payment_webhook_events", "~pos_transfer_requests", "~customer_profiles"]],
  COUPLE: [["~customer_profiles", "~vouchers"], ["couples", "milestones"], ["couple_milestone_rewards", "couple_greetings", "couple_point_logs", "couple_wishlists"], ["~customer_vouchers", "~accounts", "~invoices", "~products", "~customer_profiles"]],
  CUSTOM: [["custom_samples", "custom_inquiry_images", "custom_fee_rules"], ["custom_inquiries", "custom_requests", "custom_request_items", "custom_request_histories"], ["~customer_profiles", "~accounts", "~couples", "~products", "~invoices", "~product_variants"]],
};
// bố cục trang: các hàng khung (mỗi hàng là các "cột khung", mỗi cột khung xếp chồng các khung)
const LAYOUT = [[
  ["CATALOG", "SALES", "AFTER_SALES"],
  ["USERS", "PROMO", "COUPLE", "WALLET"],
  ["INVENTORY", "STAFF", "POS", "CUSTOM"],
]];

// ---------- kiểm tra ----------
const seen = {};
for (const [z, cols] of Object.entries(ZONES)) for (const col of cols) for (const it of col) if (!it.startsWith("~")) {
  if (!T[it]) fail("không có " + it);
  if (T[it].cluster !== z) fail(`${it} thuộc ${T[it].cluster}, không phải ${z}`);
  if (seen[it]) fail("lặp " + it); seen[it] = 1;
}
for (const t of S.tables) if (!seen[t.name]) fail("thiếu " + t.name);

// ---------- dựng từng khung (toạ độ trong khung) ----------
function buildZone(zkey) {
  const cols = ZONES[zkey];
  const colW = cols.map(col => col.some(n => !n.startsWith("~")) ? CW : GW);
  const nodes = {};
  const colItems = cols.map((col, ci) => col.map(it => {
    const ghost = it.startsWith("~"); const name = ghost ? it.slice(1) : it;
    const t = T[name]; if (!t) fail("không có " + name);
    const h = ghost ? GH : HEAD + keyCols(t).length * ROW + 3;
    const w = ghost ? Math.min(colW[ci], GW) : CW;
    return { name, ghost, t, h, w, ci };
  }));
  // các đường (chưa có toạ độ x) -> cần biết số làn mỗi khe để tính bề rộng khe
  const colHeights = colItems.map(items => items.reduce((a, it) => a + it.h, 0) + VGAP * (items.length - 1));
  const innerH = Math.max(...colHeights);
  // toạ độ y: xếp từ trên xuống, giãn đều nếu cột thấp hơn
  colItems.forEach((items, ci) => {
    const free = innerH - colHeights[ci];
    const g = VGAP + (items.length > 1 ? Math.min(free / (items.length - 1), 26) : 0);
    let y = 0;
    for (const it of items) {
      it.y = y; y += it.h + g;
      const key = it.ghost ? `${it.name}#${ci}` : it.name;
      if (nodes[key]) fail(`${zkey}: lặp ${key} trong cùng cột`);
      nodes[key] = it;
    }
  });
  // quan hệ của bảng trong khung
  const edges = [];
  for (const k in nodes) {
    const c = nodes[k]; if (c.ghost) continue;
    keyCols(c.t).forEach((col, ri) => {
      if (!col.fk) return;
      const [pn, pc] = col.fk.split(".");
      const cands = Object.values(nodes).filter(n => n.name === pn && (n.ci === c.ci || Math.abs(n.ci - c.ci) === 1));
      if (!cands.length) fail(`${zkey}: ${c.name}.${col.name} -> ${pn} không có ô ở cột cạnh bên`);
      // ưu tiên cột cạnh bên, rồi gần theo chiều dọc
      cands.sort((a, b) => ((a.ci === c.ci) - (b.ci === c.ci)) || Math.abs(a.y - c.y) - Math.abs(b.y - c.y));
      const p = cands[0];
      const pri = p.ghost ? 0 : keyCols(p.t).findIndex(x => x.name === pc);
      const cy = c.y + HEAD + ri * ROW + ROW / 2;
      const py = p.ghost ? p.y + GH / 2 : p.y + HEAD + pri * ROW + ROW / 2;
      // khe dùng: giữa 2 cột, hoặc khe bên phải nếu cùng cột (khe cuối = lề phải của khung)
      const gut = p.ci === c.ci ? c.ci : Math.min(p.ci, c.ci);
      edges.push({ c, p, col, cy, py, gut, same: p.ci === c.ci, color: COLOR[p.t.cluster] });
    });
  }
  // gán làn trong mỗi khe: các đoạn dọc không chồng nhau dùng chung làn
  const lanesPerGut = {};
  for (let g = 0; g < cols.length; g++) {
    const es = edges.filter(e => e.gut === g).sort((a, b) => Math.min(a.cy, a.py) - Math.min(b.cy, b.py));
    const laneEnd = [];
    for (const e of es) {
      const lo = Math.min(e.cy, e.py) - 3, hi = Math.max(e.cy, e.py) + 3;
      let L = laneEnd.findIndex(end => end < lo);
      if (L < 0) { L = laneEnd.length; laneEnd.push(hi); } else laneEnd[L] = hi;
      e.lane = L;
    }
    lanesPerGut[g] = laneEnd.length;
  }
  // bề rộng khe theo số làn
  const gutW = cols.map((_, g) => Math.max(GUT_MIN, 13 + lanesPerGut[g] * LANE));
  const colX = []; let x = 0;
  cols.forEach((_, ci) => { colX[ci] = x; x += colW[ci] + (ci < cols.length - 1 ? gutW[ci] : 0); });
  const lastGut = lanesPerGut[cols.length - 1] ? 10 + lanesPerGut[cols.length - 1] * LANE : 0;
  const innerW = x + lastGut;
  for (const n of Object.values(nodes)) n.x = colX[n.ci] + (colW[n.ci] - n.w) / 2;
  for (const e of edges) {
    const n = lanesPerGut[e.gut];
    const gx0 = colX[e.gut] + colW[e.gut];             // mép phải cột trái của khe
    const span = (e.gut < cols.length - 1 ? gutW[e.gut] : lastGut) - 12;
    e.lx = gx0 + 6 + (n <= 1 ? span / 2 : (e.lane + 0.5) * (span / n));
  }
  return { zkey, nodes, edges, w: innerW + 2 * ZPAD, h: innerH + ZHEAD + 2 * ZPAD - 2 };
}

const zones = Object.fromEntries(Object.keys(ZONES).map(k => [k, buildZone(k)]));

// ---------- xếp khung lên trang ----------
const availW = PW - 2 * MX, availH = BOTTOM - TOP;
const rowsH = LAYOUT.length === 1 ? [availH] : LAYOUT.map(r => Math.max(...r.map(zc => zc.reduce((a, z) => a + zones[z].h, 0) + 10 * (zc.length - 1))));
const rowsW = LAYOUT.map(r => r.reduce((a, zc) => a + Math.max(...zc.map(z => zones[z].w)), 0));

const totalH = rowsH.reduce((a, b) => a + b, 0);
const vg = LAYOUT.length > 1 ? (availH - totalH) / (LAYOUT.length - 1) : 0;
console.log("hàng rộng:", rowsW.map(Math.round).join(" "), "/", availW, " cao:", Math.round(totalH), "/", availH);
if (LAYOUT.length > 1 && vg < 8) fail("trang cao quá");
rowsW.forEach((w, i) => { if (w + 12 * (LAYOUT[i].length - 1) > availW) fail(`hàng ${i + 1} rộng quá: ${Math.round(w)}`); });
let y = TOP;
LAYOUT.forEach((r, ri) => {
  const hg = (availW - rowsW[ri]) / (r.length - 1);
  let x = MX;
  for (const zc of r) {
    const cw = Math.max(...zc.map(z => zones[z].w));
    let zy = y;
    const used = zc.reduce((a, z) => a + zones[z].h, 0) + 10 * (zc.length - 1);
    if (used > rowsH[ri]) fail("cột khung cao quá: " + zc.join(",") + " " + Math.round(used));
    const extra = (rowsH[ri] - used) / zc.length;
    for (const z of zc) {
      const Z = zones[z];
      Z.X = x; Z.Y = zy; Z.W = cw; Z.H = Z.h + extra;
      zy += Z.H + 10;
    }
    x += cw + hg;
  }
  y += rowsH[ri] + vg;
});

// ---------- vẽ ----------
let svg = "", html = "";
let nEdges = 0;
const r = 4;
for (const Z of Object.values(zones)) {
  const color = COLOR[Z.zkey];
  const ox = Z.X + ZPAD + (Z.W - Z.w) / 2, oy = Z.Y + ZHEAD + ZPAD;
  const dy = (Z.H - Z.h) / 2; // căn giữa nội dung theo chiều dọc
  html += `<div class="zone" style="left:${Z.X}px;top:${Z.Y}px;width:${Z.W}px;height:${Z.H}px;border-color:${color}55;background:${color}0d"><div class="zh" style="color:${color}">${CLNAME[Z.zkey]}</div></div>`;
  for (const e of Z.edges) {
    nEdges++;
    const X = v => ox + v, Y = v => oy + dy + v;
    const c = e.c, p = e.p;
    let x1, x2;
    if (e.same) { x1 = c.x + c.w; x2 = p.x + p.w; }
    else if (p.ci > c.ci) { x1 = c.x + c.w; x2 = p.x; }
    else { x1 = c.x; x2 = p.x + p.w; }
    const lx = e.lx, y1 = e.cy, y2 = e.py;
    const s1 = lx > x1 ? 1 : -1, s2 = lx > x2 ? 1 : -1;
    const dv = y2 > y1 ? 1 : -1;
    const rr = Math.min(r, Math.abs(y2 - y1) / 2, Math.abs(lx - x1) / 2, Math.abs(lx - x2) / 2);
    let d;
    if (Math.abs(y2 - y1) < 0.5) d = `M${X(x1)},${Y(y1)} H${X(x2)}`;
    else d = `M${X(x1)},${Y(y1)} H${X(lx - s1 * rr)} Q${X(lx)},${Y(y1)} ${X(lx)},${Y(y1 + dv * rr)} V${Y(y2 - dv * rr)} Q${X(lx)},${Y(y2)} ${X(lx - s2 * rr)},${Y(y2)} H${X(x2)}`;
    const col = e.color;
    svg += `<path d="${d}" fill="none" stroke="${col}" stroke-width="1.15"/>`;
    // đầu con: chân chim (nhiều) hoặc vạch (một - một)
    const a = X(x1), b = Y(y1), sa = s1;
    if (e.col.uq) svg += `<path d="M${a + sa * 5},${b - 3.5} V${b + 3.5}" stroke="${col}" stroke-width="1.2"/>`;
    else svg += `<path d="M${a},${b - 3.6} L${a + sa * 6},${b} L${a},${b + 3.6}" fill="none" stroke="${col}" stroke-width="1.1"/>`;
    // đầu cha: hai vạch
    const c2 = X(x2), d2 = Y(y2), sb = s2;
    svg += `<path d="M${c2 + sb * 3.5},${d2 - 3.5} V${d2 + 3.5} M${c2 + sb * 6.5},${d2 - 3.5} V${d2 + 3.5}" stroke="${col}" stroke-width="1.1"/>`;
  }
  for (const k in Z.nodes) {
    const n = Z.nodes[k], color2 = COLOR[n.t.cluster];
    const left = ox + n.x, top = oy + dy + n.y;
    if (n.ghost) { html += `<div class="ghost" style="left:${left}px;top:${top}px;width:${n.w}px;height:${GH}px;border-color:${color2};color:${color2};font-size:${fit(n.name, n.w - 10, 9.4, 0.66)}px">${n.name}</div>`; continue; }
    const rows = keyCols(n.t).map(c => `<div class="row" style="font-size:${fit(c.name, n.w - 30, 9.4, 0.46)}px"><span class="b ${c.pk ? "pk" : "fk"}">${c.pk ? "PK" : "FK"}</span>${c.name}</div>`).join("");
    html += `<div class="card" style="left:${left}px;top:${top}px;width:${n.w}px;height:${n.h}px;border-color:${color2}"><div class="head" style="background:${color2};font-size:${fit(n.name, n.w - 10, 10, 0.56)}px">${n.name}</div>${rows}</div>`;
  }
}
const allFk = S.tables.reduce((a, t) => a + t.columns.filter(c => c.fk).length, 0);
if (nEdges !== allFk) fail(`vẽ ${nEdges}/${allFk} quan hệ`);

fs.writeFileSync(outPath, `<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><title>ERD CSDL LoveTee</title><style>
@page { size: 420mm 297mm; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: "Segoe UI", Arial, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.page { position: relative; width: ${PW}px; height: ${PH}px; overflow: hidden; background: #fff; }
h1 { position: absolute; left: ${MX}px; top: 13px; font-size: 24px; font-weight: 800; color: #0f172a; }
h1 small { font-size: 13px; font-weight: 600; color: #64748b; margin-left: 10px; }
.zone { position: absolute; border: 1.4px solid; border-radius: 8px; }
.zh { position: absolute; left: 9px; top: 3px; font-size: 12px; font-weight: 800; }
svg { position: absolute; left: 0; top: 0; z-index: 2; pointer-events: none; }
.card { position: absolute; z-index: 3; background: #fff; border: 1.2px solid; border-radius: 4px; overflow: hidden; }
.head { height: ${HEAD}px; line-height: ${HEAD}px; padding: 0 5px; color: #fff; font-weight: 700; font-size: 10px; white-space: nowrap; overflow: hidden; }
.row { height: ${ROW}px; line-height: ${ROW}px; padding: 0 4px; font-size: 9.4px; color: #1e293b; white-space: nowrap; overflow: hidden; }
.b { display: inline-block; width: 17px; text-align: center; font-size: 6.8px; font-weight: 800; border-radius: 2px; line-height: 9px; margin-right: 3px; vertical-align: 1px; }
.pk { background: #fde68a; color: #92400e; } .fk { background: #bfdbfe; color: #1e3a8a; }
.ghost { position: absolute; z-index: 3; background: #fff; border: 1.2px dashed; border-radius: 4px; font-size: 9.4px; font-weight: 700; line-height: ${GH - 2}px; padding: 0 5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.legend { position: absolute; right: ${MX}px; top: 20px; font-size: 11px; color: #475569; }
</style></head><body><section class="page">
<h1>ERD cơ sở dữ liệu LoveTee <small>64 bảng · 125 quan hệ · mỗi bảng hiện khóa chính (PK) và khóa ngoại (FK)</small></h1>
<div class="legend">Chân chim = phía "nhiều" · Ô nét đứt = bảng thuộc khung khác</div>
<svg width="${PW}" height="${PH}">${svg}</svg>${html}
</section></body></html>`);
console.log("OK", nEdges, "quan hệ");
